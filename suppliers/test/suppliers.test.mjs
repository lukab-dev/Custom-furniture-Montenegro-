import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseCategoryPage, parseProductPage, parseCards } from '../lib/okov.mjs';
import { importPricelist } from '../lib/dekoriva.mjs';
import { parsePrice, parseCsv, diffCatalogue } from '../lib/util.mjs';

const fx = n => fs.readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');

test('okov category page', () => {
  const c = parseCategoryPage(fx('category.html'));
  assert.equal(c.sortUrl, 'sarke-za-namjestaj');
  assert.equal(c.misId, '010201');
  assert.equal(c.total, 89);
  assert.equal(c.token, 'TESTTOKEN');
  assert.deepEqual(c.path, ['Okovi za namještaj', 'Šarke za namještaj']);
  assert.equal(c.products.length, 3);
  const p = c.products[0];
  assert.equal(p.sku, 'ZM-ECHC09BEO');
  assert.equal(p.id, 227);
  assert.equal(p.name, 'Klap šarka ravna+podloška sa usporivačem GTV');
  assert.equal(p.brand, 'GTV');
  assert.equal(p.price, 0.99);
  assert.equal(p.oldPrice, null);
  assert.deepEqual(p.tags, []);
  assert.equal(p.available, true);
  assert.equal(p.url, 'https://www.okov.me/mn/proizvodi/klap-sarka-ravnapodloska-sa-usporivacem-gtv');
  assert.match(p.image, /^https:\/\/www\.okov\.me\/img\/products\/[^/]+\.png$/);
});

test('okov sale card keeps the old price and labels', () => {
  const sale = parseCategoryPage(fx('category.html')).products[2];
  assert.ok(sale.oldPrice > sale.price);
  assert.ok(sale.tags.length >= 1);
});

test('okov product page', () => {
  const d = parseProductPage(fx('product.html'));
  assert.equal(d.sku, 'PK-0-H45-500');
  assert.equal(d.ean, '5908231306326');
  assert.equal(d.unit, 'par');
  assert.equal(d.price, 5.5);
  assert.equal(d.available, true);
  assert.equal(d.specs['Završna obrada'], 'galvanizovana');
  assert.equal(d.specs['Dužina klizača'], '500 mm');
  assert.equal(d.specs['Max nosivost'], '35 kg');
});

test('empty and end-of-list responses give no cards', () => {
  assert.deepEqual(parseCards('reachedMax'), []);
});

test('prices in local and plain notation', () => {
  assert.equal(parsePrice('1.234,50 €'), 1234.5);
  assert.equal(parsePrice('5,50'), 5.5);
  assert.equal(parsePrice('5.50'), 5.5);
  assert.equal(parsePrice(''), null);
});

test('csv with quotes, semicolons and comments', () => {
  const rows = parseCsv('# note\na;b\n"x, ""y""";2\n\n');
  assert.deepEqual(rows, [{ a: 'x, "y"', b: '2' }]);
  assert.deepEqual(parseCsv('a,b\nx; y,2\n'), [{ a: 'x; y', b: '2' }]);
});

test('dekoriva price list', () => {
  const head = 'code,manufacturer,name,type,texture,thickness_mm,length_mm,width_mm,price_eur,price_unit,vat_included,hex,grain,in_stock,engine_material,engine_color,note,updated\n';
  const { items, errors } = importPricelist(head +
    'T100,Maker,Test white,melamine,ST9,18,2800,2070,57.96,sheet,yes,#F4F4F1,no,yes,mel,white,,2026-11-01\n' +
    'T200,Maker,Test oak,melamine,ST37,18,2800,2070,"12,50",m2,no,,yes,,,,,\n' +
    'T100,Maker,Test white,melamine,ST9,18,2800,2070,60,sheet,,,,,,,,\n' +
    'T300,Maker,Bad,granite,,18,,,1,sheet,,,,,,,,\n');
  assert.equal(items.length, 2);
  assert.equal(errors.length, 2);
  const w = items.find(i => i.code === 'T100');
  assert.equal(w.id, 'T100|ST9|18|2800X2070');
  assert.equal(w.pricePerM2, 10);
  assert.equal(w.vatIncluded, true);
  assert.deepEqual(w.engine, { material: 'mel', color: 'white' });
  const o = items.find(i => i.code === 'T200');
  assert.equal(o.pricePerSheet, 72.45);
  assert.equal(o.grain, true);
  assert.equal(o.available, null);
});

test('catalogue diff', () => {
  const d = diffCatalogue(
    [{ sku: 'A', name: 'a', price: 1, available: true }, { sku: 'B', name: 'b', price: 2, available: true }],
    [{ sku: 'A', name: 'a', price: 1.2, available: false }, { sku: 'C', name: 'c', price: 3, available: true }], 'sku');
  assert.deepEqual(d.price, [{ sku: 'A', name: 'a', from: 1, to: 1.2 }]);
  assert.deepEqual(d.stock, [{ sku: 'A', name: 'a', available: false }]);
  assert.equal(d.added[0].sku, 'C');
  assert.equal(d.removed[0].sku, 'B');
});
