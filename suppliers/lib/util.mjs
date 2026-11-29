import fs from 'node:fs';
import path from 'node:path';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function decodeEntities(s) {
  return String(s)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

export const clean = s => decodeEntities(s).replace(/\s+/g, ' ').trim();

// "1.234,50" -> 1234.5 ; "5,50" -> 5.5 ; "5.50" -> 5.5
export function parsePrice(s) {
  if (s == null) return null;
  let v = String(s).replace(/[^\d.,]/g, '');
  if (!v) return null;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

// Pretty JSON, but every element of the arrays named in `rowKeys` on one line: small, stable git diffs.
export function writeJson(file, data, rowKeys = []) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const marks = [];
  const body = JSON.stringify(data, (k, v) => {
    if (rowKeys.includes(k) && Array.isArray(v)) return v.map(row => { marks.push(JSON.stringify(row)); return `\u0000${marks.length - 1}\u0000`; });
    return v;
  }, 2).replace(/"\\u0000(\d+)\\u0000"/g, (_, i) => marks[+i]);
  fs.writeFileSync(file, body + '\n');
}

// Minimal RFC 4180 CSV reader. Returns an array of objects keyed by the header row.
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  // Excel in this region saves with semicolons: take whichever the header row uses.
  const head0 = text.split(/\r?\n/).find(l => l.trim() && !l.trim().startsWith('#')) || '';
  const sep = (head0.match(/;/g) || []).length > (head0.match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const live = rows.filter(r => r.some(v => v.trim() !== '') && !r[0].trim().startsWith('#'));
  if (!live.length) return [];
  const head = live[0].map(h => h.trim().toLowerCase());
  return live.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

// Compare two catalogues (arrays with a key field) and describe what moved.
export function diffCatalogue(prev, next, key, nameOf = p => p.name) {
  const before = new Map((prev || []).map(p => [p[key], p]));
  const after = new Map(next.map(p => [p[key], p]));
  const out = { added: [], removed: [], price: [], stock: [] };
  for (const [k, p] of after) {
    const o = before.get(k);
    if (!o) { out.added.push({ [key]: k, name: nameOf(p), price: p.price }); continue; }
    if (o.price !== p.price) out.price.push({ [key]: k, name: nameOf(p), from: o.price, to: p.price });
    if (o.available !== undefined && o.available !== p.available) out.stock.push({ [key]: k, name: nameOf(p), available: p.available });
  }
  for (const [k, o] of before) if (!after.has(k)) out.removed.push({ [key]: k, name: nameOf(o), price: o.price });
  return out;
}

export function logChanges(file, supplier, at, diff, keep = 60) {
  const total = diff.added.length + diff.removed.length + diff.price.length + diff.stock.length;
  if (!total) return 0;
  const log = readJson(file, []);
  log.unshift({ at, supplier, counts: { added: diff.added.length, removed: diff.removed.length, price: diff.price.length, stock: diff.stock.length }, ...diff });
  writeJson(file, log.slice(0, keep), ['added', 'removed', 'price', 'stock']);
  return total;
}
