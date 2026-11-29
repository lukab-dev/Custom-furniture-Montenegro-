/*
 * Okov (www.okov.me) catalogue reader.
 *
 * The shop has no public API. Category pages are server-rendered (first 32 products) and the
 * rest loads through the shop's own "load more" endpoint, POST /sort/products-partial, which
 * returns the same product cards as HTML and the literal text "reachedMax" at the end.
 * Product pages carry schema.org JSON-LD (EAN, description, weight), the unit of sale and a
 * specification table (finish/colour, dimensions, load…).
 *
 * robots.txt asks for Crawl-delay: 10, so every request waits `delayMs` (default 10 s).
 */
import { sleep, clean, parsePrice, decodeEntities } from './util.mjs';

export const BASE = 'https://www.okov.me';
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// ---------- parsing (pure, covered by tests) ----------

export function parseCards(html) {
  const out = [];
  const chunks = html.split(/<div[^>]*class="product_box"/).slice(1);
  for (const c of chunks) {
    const a = c.match(/<a\s[^>]*class="product_link"[^>]*>/);
    if (!a) continue;
    const attr = n => { const m = a[0].match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? decodeEntities(m[1]) : null; };
    const sku = attr('data-mis-id');
    if (!sku) continue;
    const state = (c.match(/availability--([a-z-]+)/) || [])[1] || null;
    const label = c.match(/class="upper_info[^"]*">[\s\S]*?<span>([^<]*)<\/span>/);
    const img = c.match(/<div class="product_img">[\s\S]*?<img[^>]*\ssrc="([^"]+)"/);
    const brand = c.match(/class="product_title[^"]*">\s*<span>([^<]*)<\/span>/);
    const price = c.match(/class="regular_price">\s*([\d.,]+)\s*€/);
    const old = c.match(/class="old_price">\s*([\d.,]+)\s*€/);
    const tags = [...c.matchAll(/class="sale_label[^"]*"[^>]*>([^<]+)</g)]
      .filter(m => !/visibility:\s*hidden/.test(m[0])).map(m => clean(m[1])).filter(Boolean);
    out.push({
      sku,
      id: Number(attr('data-product-id')) || null,
      name: clean(attr('title') || ''),
      brand: brand ? clean(brand[1]) || null : null,
      price: price ? parsePrice(price[1]) : null,
      oldPrice: old ? parsePrice(old[1]) : null,
      tags,
      available: state === 'active',
      availability: label ? clean(label[1]) : state,
      url: attr('href'),
      image: img ? new URL(img[1].replace('/thumbs/', '/'), BASE).href : null
    });
  }
  return out;
}

export function parseCategoryPage(html) {
  const snaps = [...html.matchAll(/wire:snapshot="([^"]*)"/g)].map(m => decodeEntities(m[1]));
  const raw = snaps.find(s => s.includes('"sortMisId"'));
  if (!raw) throw new Error('category component not found on page (layout changed?)');
  const d = JSON.parse(raw).data;
  const crumbs = (d.breadcrumbs?.[0] || []).map(b => b?.[0]?.name).filter(Boolean);
  const total = html.match(/class="products_count[^"]*"[^>]*>\s*<span>\s*(\d+)/);
  const token = html.match(/csrf-token"\s+content="([^"]+)"/) || html.match(/csrf-token="([^"]+)"/);
  return {
    sortUrl: d.sortUrl, misId: d.sortMisId, name: d.h1 || crumbs.at(-1) || d.sortUrl, path: crumbs,
    total: total ? Number(total[1]) : null,
    token: token ? token[1] : null,
    products: parseCards(html)
  };
}

export function parseProductPage(html) {
  let ld = null;
  for (const m of html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(m[1]);
      const list = Array.isArray(j) ? j : j['@graph'] || [j];
      ld = list.find(x => x && x['@type'] === 'Product') || ld;
    } catch { /* ignore broken blocks */ }
  }
  const unit = html.match(/class="price_per">\s*\/?\s*([^<]*)</);
  const from = html.indexOf('id="tec_tab"');
  const to = from < 0 ? -1 : html.indexOf('id="dec_tab"', from);
  const seg = from < 0 ? '' : html.slice(from, to < 0 ? from + 8000 : to);
  const specs = {};
  for (const m of seg.matchAll(/<div class="item">\s*<span>([^<]*)<\/span>\s*<span[^>]*>\s*([^<]*?)\s*<\/span>/g)) {
    const k = clean(m[1]).replace(/:$/, ''), v = clean(m[2]);
    if (k && v) specs[k] = v;
  }
  const offer = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
  return {
    sku: ld?.sku || null,
    unit: unit ? clean(unit[1]) || null : null,
    ean: ld?.gtin13 || ld?.gtin || null,
    mpn: ld?.mpn || null,
    description: ld?.description ? clean(ld.description) : null,
    weightKg: ld?.weight?.value ?? null,
    price: offer?.price != null ? parsePrice(offer.price) : null,
    available: offer?.availability ? /InStock/.test(offer.availability) : null,
    specs
  };
}

// ---------- network ----------

export function createClient({ delayMs = 10000, log = () => {} } = {}) {
  const jar = new Map();
  let last = 0;
  async function request(url, init = {}, tries = 3) {
    for (let n = 1; ; n++) {
      const wait = last + delayMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      try {
        const res = await fetch(url, {
          ...init,
          headers: { 'user-agent': UA, 'accept-language': 'sr-ME,sr;q=0.9,en;q=0.5', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...init.headers },
          signal: AbortSignal.timeout(60000)
        });
        for (const c of res.headers.getSetCookie?.() || []) {
          const [pair] = c.split(';'); const i = pair.indexOf('=');
          if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
        }
        if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
        return res;
      } catch (e) {
        if (n >= tries) throw new Error(`${url}: ${e.message}`);
        log(`  retry ${n} after error: ${e.message}`);
        await sleep(delayMs * n * 2);
      }
    }
  }
  return { request };
}

// Reads one whole category. `path` is e.g. "okovi/okovi-za-namjestaj/klizaci".
export async function fetchCategory(client, path, { log = () => {}, pageSize = 32, maxPages = 80 } = {}) {
  const url = `${BASE}/mn/${path}`;
  const res = await client.request(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const page = parseCategoryPage(await res.text());
  const products = new Map(page.products.map(p => [p.sku, p]));
  let offset = page.products.length;
  for (let n = 0; n < maxPages && page.products.length >= pageSize && (page.total == null || products.size < page.total); n++) {
    const r = await client.request(`${BASE}/sort/products-partial`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/plain, */*', 'x-requested-with': 'XMLHttpRequest', 'x-csrf-token': page.token, referer: url },
      body: JSON.stringify({ sortUrl: page.sortUrl, ordering: 'popular', betweenPrices: [], descFilters: [], numericFilters: [], deliverable: false, offset, mergedManufs: [], sortMisId: page.misId, action: null })
    });
    if (!r.ok) throw new Error(`load more at ${offset}: HTTP ${r.status}`);
    const html = await r.text();
    if (html.trim() === 'reachedMax') break;
    const more = parseCards(html);
    if (!more.length) break;
    more.forEach(p => products.set(p.sku, p));
    offset += more.length;
    log(`  ${products.size}/${page.total ?? '?'}`);
  }
  return { path, slug: page.sortUrl, misId: page.misId, name: page.name, breadcrumb: page.path, total: page.total, products: [...products.values()] };
}

export async function fetchProduct(client, url) {
  const res = await client.request(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return parseProductPage(await res.text());
}
