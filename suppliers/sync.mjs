#!/usr/bin/env node
/*
 * Supplier sync for Mjera. No dependencies, Node 20+.
 *
 *   node suppliers/sync.mjs              everything: okov + dekoriva + prices
 *   node suppliers/sync.mjs okov         read Okov's furniture-hardware categories
 *       --only=klizaci,sarke-za-namjestaj   just these categories (others keep their last data)
 *       --details=N                         product pages to read for unit/EAN/specs (0 = none)
 *   node suppliers/sync.mjs dekoriva     import suppliers/dekoriva/pricelist.csv
 *   node suppliers/sync.mjs prices       rebuild data/suppliers/prices.json from mapping.json
 *
 * Output (static JSON, served with the site): data/suppliers/{okov,dekoriva,prices,changes,index}.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, writeJson, diffCatalogue, logChanges } from './lib/util.mjs';
import { BASE, createClient, fetchCategory, fetchProduct } from './lib/okov.mjs';
import { importPricelist } from './lib/dekoriva.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'data', 'suppliers');
const F = n => path.join(OUT, n);
const log = (...a) => console.log(...a);

const args = process.argv.slice(2);
const cmd = args.find(a => !a.startsWith('--')) || 'all';
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => { const [k, v = 'true'] = a.slice(2).split('='); return [k, v]; }));

async function syncOkov() {
  const cfg = readJson(path.join(HERE, 'okov.config.json'));
  const mapping = readJson(path.join(HERE, 'mapping.json'), {});
  const prev = readJson(F('okov.json'), { products: [], categories: [] });
  const prevBySku = new Map(prev.products.map(p => [p.sku, p]));
  const only = opt.only ? opt.only.split(',') : null;
  const client = createClient({ delayMs: Number(opt.delay ?? cfg.delayMs), log });
  const now = new Date().toISOString();
  const products = new Map(), categories = [], warnings = [];
  const add = (p, slug) => {
    const have = products.get(p.sku);
    if (have) { if (!have.categories.includes(slug)) have.categories.push(slug); return; }
    products.set(p.sku, { ...p, category: slug, categories: [slug] });
  };
  const keepOld = (slug, why) => {
    const old = prev.products.filter(p => p.categories?.includes(slug));
    old.forEach(p => add(p, slug));
    const cat = prev.categories.find(c => c.slug === slug);
    if (cat) categories.push(cat);
    if (why) warnings.push(`${slug}: ${why}; kept ${old.length} products from the last sync`);
  };

  for (const catPath of cfg.categories) {
    const slug = catPath.split('/').pop();
    if (only && !only.includes(slug)) { keepOld(slug); continue; }
    log(`okov › ${slug}`);
    try {
      const c = await fetchCategory(client, catPath, { log });
      if (c.total && c.products.length < c.total * 0.8) throw new Error(`only ${c.products.length} of ${c.total} products came back`);
      c.products.forEach(p => add(p, slug));
      categories.push({ slug, path: catPath, url: `${BASE}/mn/${catPath}`, name: c.name, breadcrumb: c.breadcrumb, misId: c.misId, count: c.products.length, syncedAt: now });
      log(`  ${c.products.length} products`);
    } catch (e) {
      log(`  FAILED: ${e.message}`);
      keepOld(slug, e.message);
    }
  }

  // Details (unit of sale, EAN, specs such as finish/colour) come from product pages, one request each.
  // Fill a bounded number per run: mapped items first, then items never read, then the stalest.
  for (const p of products.values()) { const o = prevBySku.get(p.sku); if (o?.details) p.details = o.details; }
  const budget = Number(opt.details ?? cfg.detailsPerRun);
  const mapped = new Set(Object.values(mapping.hardware || {}).map(m => m.sku).filter(Boolean));
  const stale = Date.now() - cfg.detailsMaxAgeDays * 864e5;
  const rank = p => (mapped.has(p.sku) ? 0 : !p.details ? 1 : 2);
  const queue = [...products.values()]
    .filter(p => p.url && (!p.details || Date.parse(p.details.fetchedAt) < stale || (mapped.has(p.sku) && Date.parse(p.details.fetchedAt) < Date.now() - 6 * 864e5)))
    .sort((a, b) => rank(a) - rank(b) || (a.details?.fetchedAt || '').localeCompare(b.details?.fetchedAt || ''))
    .slice(0, budget);
  if (queue.length) log(`okov › details for ${queue.length} products`);
  let done = 0;
  for (const p of queue) {
    try {
      const d = await fetchProduct(client, p.url);
      if (d) { p.details = { unit: d.unit, ean: d.ean, mpn: d.mpn, description: d.description, weightKg: d.weightKg, specs: d.specs, fetchedAt: new Date().toISOString() }; done++; }
    } catch (e) { warnings.push(`details ${p.sku}: ${e.message}`); }
  }

  const list = [...products.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  if (!list.length) throw new Error('Okov sync produced no products; nothing written');
  const fresh = categories.filter(c => c.syncedAt === now).length;
  if (!fresh) throw new Error('every Okov category failed; nothing written\n' + warnings.join('\n'));
  writeJson(F('okov.json'), {
    supplier: 'okov', name: 'Okov d.o.o. Podgorica', source: BASE, syncedAt: now, currency: 'EUR',
    priceNote: 'Public web-shop prices per unit of sale (details.unit). Assumed to include 21% VAT; confirm with Okov.',
    counts: { products: list.length, categories: categories.length, withDetails: list.filter(p => p.details).length },
    warnings, categories, products: list
  }, ['products', 'categories']);
  // The first import is not a change: only log against an earlier catalogue.
  const changed = prev.products.length ? logChanges(F('changes.json'), 'okov', now, diffCatalogue(prev.products, list, 'sku')) : 0;
  log(`okov: ${list.length} products in ${categories.length} categories, ${done} detail pages, ${changed} changes, ${warnings.length} warnings`);
  warnings.forEach(w => log('  ! ' + w));
}

function syncDekoriva() {
  const src = path.join(HERE, 'dekoriva', 'pricelist.csv');
  const { items, errors } = importPricelist(fs.readFileSync(src, 'utf8'));
  if (errors.length) throw new Error('dekoriva/pricelist.csv has problems:\n  ' + errors.join('\n  '));
  const prev = readJson(F('dekoriva.json'), { items: [] });
  const now = new Date().toISOString();
  const same = JSON.stringify(prev.items) === JSON.stringify(items);
  writeJson(F('dekoriva.json'), {
    supplier: 'dekoriva', name: 'Dekoriva Co d.o.o.', source: 'https://dekoriva.me',
    syncedAt: same && prev.syncedAt ? prev.syncedAt : now, currency: 'EUR',
    priceNote: 'Imported from suppliers/dekoriva/pricelist.csv (their quote). The website publishes no prices.',
    counts: { items: items.length, priced: items.filter(i => i.price != null).length },
    items
  }, ['items']);
  const changed = prev.items.length ? logChanges(F('changes.json'), 'dekoriva', now, diffCatalogue(prev.items, items, 'id', i => [i.code, i.name].filter(Boolean).join(' '))) : 0;
  log(`dekoriva: ${items.length} items, ${changed} changes`);
}

function buildPrices() {
  const mapping = readJson(path.join(HERE, 'mapping.json'));
  const okov = readJson(F('okov.json'), { products: [] });
  const dek = readJson(F('dekoriva.json'), { items: [] });
  const bySku = new Map(okov.products.map(p => [p.sku, p]));
  const byId = new Map(dek.items.map(i => [i.id, i]));
  const out = { generatedAt: null, currency: 'EUR', sources: { okov: okov.syncedAt || null, dekoriva: dek.syncedAt || null }, hardware: {}, boards: {}, unmapped: [], problems: [] };
  for (const [key, m] of Object.entries(mapping.hardware || {})) {
    if (!m.sku) { out.unmapped.push(`hardware.${key}`); continue; }
    const p = bySku.get(m.sku);
    if (!p) { out.problems.push(`hardware.${key}: SKU ${m.sku} is no longer in the Okov catalogue`); continue; }
    if (!p.available) out.problems.push(`hardware.${key}: ${m.sku} is not available right now`);
    const per = m.per || 1;
    out.hardware[key] = { price: Math.round((p.price / per) * 1e4) / 1e4, listPrice: p.price, per, vatIncluded: true, supplier: 'okov', sku: p.sku, name: p.name, brand: p.brand, unit: p.details?.unit || null, available: p.available, url: p.url };
  }
  for (const [key, m] of Object.entries(mapping.boards || {})) {
    if (!m.id) { out.unmapped.push(`boards.${key}`); continue; }
    const i = byId.get(String(m.id).toUpperCase());
    if (!i) { out.problems.push(`boards.${key}: ${m.id} is not in the Dekoriva price list`); continue; }
    if (i.pricePerSheet == null) out.problems.push(`boards.${key}: ${m.id} has no sheet price`);
    out.boards[key] = { pricePerSheet: i.pricePerSheet, pricePerM2: i.pricePerM2, sheet: i.sheet, thickness: i.thickness, vatIncluded: i.vatIncluded, supplier: 'dekoriva', id: i.id, code: i.code, name: i.name, available: i.available };
  }
  const prev = readJson(F('prices.json'), {});
  const strip = o => JSON.stringify({ ...o, generatedAt: null });
  out.generatedAt = strip(prev) === strip(out) && prev.generatedAt ? prev.generatedAt : new Date().toISOString();
  writeJson(F('prices.json'), out);
  log(`prices: ${Object.keys(out.hardware).length} hardware, ${Object.keys(out.boards).length} boards mapped; ${out.unmapped.length} unmapped, ${out.problems.length} problems`);
  out.problems.forEach(p => log('  ! ' + p));
}

function buildIndex() {
  const okov = readJson(F('okov.json')), dek = readJson(F('dekoriva.json')), prices = readJson(F('prices.json'));
  const index = {
    suppliers: {
      okov: okov && { name: okov.name, file: 'okov.json', syncedAt: okov.syncedAt, ...okov.counts, warnings: okov.warnings.length },
      dekoriva: dek && { name: dek.name, file: 'dekoriva.json', syncedAt: dek.syncedAt, ...dek.counts }
    },
    prices: prices && { file: 'prices.json', generatedAt: prices.generatedAt, unmapped: prices.unmapped.length, problems: prices.problems.length },
    changes: { file: 'changes.json' }
  };
  writeJson(F('index.json'), index);
}

try {
  if (!['all', 'okov', 'dekoriva', 'prices'].includes(cmd)) throw new Error(`unknown command "${cmd}" (use okov, dekoriva, prices or nothing for all)`);
  if (cmd === 'all' || cmd === 'okov') await syncOkov();
  if (cmd === 'all' || cmd === 'dekoriva') syncDekoriva();
  buildPrices();
  buildIndex();
} catch (e) {
  console.error('sync failed: ' + e.message);
  process.exit(1);
}
