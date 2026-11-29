/*
 * Dekoriva Co (dekoriva.me) — board supplier.
 *
 * Their website is a brochure: no product list, decor codes or prices are published, so there is
 * nothing to read automatically. Prices come from their quote / price list instead: keep it in
 * suppliers/dekoriva/pricelist.csv and this turns it into the same JSON shape the Okov sync writes.
 */
import { parseCsv, parsePrice } from './util.mjs';

export const TYPES = ['melamine', 'mdf', 'hdf', 'plywood', 'hpl', 'worktop', 'osb', 'edge', 'other'];
export const COLUMNS = ['code', 'manufacturer', 'name', 'type', 'texture', 'thickness_mm', 'length_mm', 'width_mm',
  'price_eur', 'price_unit', 'vat_included', 'hex', 'grain', 'in_stock', 'engine_material', 'engine_color', 'note', 'updated'];

const yes = v => /^(1|y|yes|da|true|x)$/i.test(v || '');
const no = v => /^(0|n|no|ne|false)$/i.test(v || '');
const num = v => (v === '' || v == null ? null : parsePrice(v));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

export function importPricelist(csvText) {
  const errors = [], items = [], seen = new Set();
  parseCsv(csvText).forEach((r, i) => {
    const line = i + 2, fail = m => errors.push(`row ${line}: ${m}`);
    if (!r.code) return fail('missing code');
    const type = (r.type || '').toLowerCase();
    if (!TYPES.includes(type)) return fail(`type "${r.type}" is not one of ${TYPES.join(', ')}`);
    const t = num(r.thickness_mm), L = num(r.length_mm), W = num(r.width_mm), price = num(r.price_eur);
    const unit = (r.price_unit || (type === 'edge' ? 'm' : 'sheet')).toLowerCase();
    if (!['sheet', 'm2', 'm', 'piece'].includes(unit)) return fail(`price_unit "${r.price_unit}" must be sheet, m2, m or piece`);
    if (r.hex && !/^#[0-9a-f]{6}$/i.test(r.hex)) return fail(`hex "${r.hex}" must look like #c9a679`);
    const id = [r.code, r.texture, t, L && W ? `${L}x${W}` : ''].filter(v => v !== '' && v != null).join('|').toUpperCase();
    if (seen.has(id)) return fail(`duplicate of ${id}`);
    seen.add(id);
    const area = L && W ? (L * W) / 1e6 : null;
    let perSheet = null, perM2 = null;
    if (price != null && unit === 'sheet') { perSheet = price; perM2 = area ? round(price / area) : null; }
    if (price != null && unit === 'm2') { perM2 = price; perSheet = area ? round(price * area) : null; }
    items.push({
      id, code: r.code, manufacturer: r.manufacturer || null, name: r.name || null, type,
      texture: r.texture || null, thickness: t, sheet: L && W ? [L, W] : null,
      price, priceUnit: unit, pricePerSheet: perSheet, pricePerM2: perM2,
      vatIncluded: no(r.vat_included) ? false : yes(r.vat_included) ? true : null,
      hex: r.hex ? r.hex.toLowerCase() : null, grain: yes(r.grain),
      available: r.in_stock === '' ? null : !no(r.in_stock),
      engine: r.engine_material ? { material: r.engine_material, color: r.engine_color || null } : null,
      note: r.note || null, updated: r.updated || null
    });
  });
  items.sort((a, b) => a.id.localeCompare(b.id));
  return { items, errors };
}
