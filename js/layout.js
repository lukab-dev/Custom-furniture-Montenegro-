/*
 * Turns a user design (state) into geometry: rows, compartments, fronts.
 * All geometry in millimetres. Origin = bottom-left of the carcass body (above the base).
 *
 * Every product (lowboard, sideboard, shelf, wall board, wardrobe) is a stack of rows between
 * full-width horizontals. Rows are equal in height, except in a wardrobe: low rows at the bottom,
 * one tall hanging row, and a top row that takes what is left.
 */
(function () {
  const C = MJERA.config;
  const tr = (...a) => MJERA.t(...a);

  function rng(seed) {             // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function product(state) {
    return C.products.find(p => p.id === state.product) || C.products.find(p => p.id === 'shelf');
  }
  function materialOf(state) { return C.materials.find(m => m.id === state.material) || C.materials[0]; }

  function baseHeight(state) {
    const p = product(state);
    if (p.wall || !p.bases.includes(state.base)) return 0;
    if (state.base === 'plinth') return C.build.plinthHeight;
    if (state.base === 'legs') return C.build.legHeight;
    return 0;
  }

  // Tallest hanging row whose back piece still fits across a back sheet
  function hangMax(state) {
    const m = materialOf(state);
    return Math.min(C.build.wardrobe.hangMax, m.back.sheet[1] - 2 * C.build.trim - C.build.t - 2);
  }
  // Wardrobe row heights, bottom to top, or null when R rows do not fit
  function wardrobeRows(state, R) {
    const t = C.build.t, w = C.build.wardrobe;
    const Hb = state.height * 10 - baseHeight(state);
    const rest = Hb - (R + 1) * t - (R - 2) * w.lowerRow;
    if (R < 2 || rest - w.topMin < w.hangMin) return null;
    const hang = Math.min(hangMax(state), rest - w.topMin);
    return Array(R - 2).fill(w.lowerRow).concat([hang, rest - hang]);
  }

  function rowRange(state) {
    const p = product(state);
    if (p.layout === 'wardrobe') {
      let hi = 2;
      while (hi < 6 && wardrobeRows(state, hi + 1)) hi++;
      return { min: 2, max: hi };
    }
    const t = C.build.t;
    const Hb = state.height * 10 - baseHeight(state);
    const { min, max } = p.limits.rowHeight;
    let lo = Math.max(1, Math.ceil((Hb - t) / (max + t)));
    let hi = Math.max(1, Math.floor((Hb - t) / (min + t)));
    if (hi < lo) hi = lo;
    return { min: lo, max: hi };
  }

  // Ratios of compartment widths for each row, by style.
  function rowRatios(style, n, r, R, random) {
    switch (style) {
      case 'brick':
        if (r % 2 === 1 && n > 1) return [0.5].concat(Array(n - 1).fill(1), [0.5]);
        return Array(n).fill(1);
      case 'cascade': {
        const g = 1.32;
        const arr = Array.from({ length: n }, (_, i) => Math.pow(g, i));
        return r % 2 === 1 ? arr.reverse() : arr;
      }
      case 'mosaic': {
        const k = Math.max(1, n + Math.round(random() * 2 - 1));
        return Array.from({ length: k }, () => 0.55 + random() * 0.9);
      }
      default:
        return Array(n).fill(1);
    }
  }

  function build(state) {
    const t = C.build.t;
    const prod = product(state);
    const material = materialOf(state);
    const color = material.colors.find(c => c.id === state.color) || material.colors[0];
    const backT = material.back.t;           // full back, or end braces when backs are off
    const hasBack = !!(state.back || prod.forceBack);
    const baseKind = prod.wall || !prod.bases.includes(state.base) ? 'none' : state.base;
    const style = (prod.styles || C.styles.map(s => s.id)).includes(state.style) ? state.style : 'raster';

    const W = state.width * 10;
    const H = state.height * 10;
    const D = state.depth * 10;
    const base = baseHeight(state);
    const Hb = H - base;
    const Wi = W - 2 * t;
    const range = rowRange(state);
    const R = Math.min(range.max, Math.max(range.min, state.rows));
    const heights = prod.layout === 'wardrobe' ? wardrobeRows(state, R) : Array(R).fill((Hb - (R + 1) * t) / R);
    const hangRow = prod.layout === 'wardrobe' ? R - 2 : -1;
    const h = heights[0];                          // clear height of a regular row

    // Bottom edge of every horizontal (body coords): levels[0] = bottom board … levels[R] = top board
    const levels = [0];
    heights.forEach((hh, i) => levels.push(levels[i] + t + hh));

    // Column count from density: sparse = widest bays, dense = narrowest.
    const [wide, narrow] = prod.limits.bay;
    const target = wide - (state.density / 100) * (wide - narrow);
    const n = Math.max(1, Math.round((Wi + t) / (target + t)));
    const random = rng(state.seed || 1);

    // Drawers need a runner that fits behind the inset front
    const Dc = D - backT;
    const rs = MJERA.hardware.spec('runner');
    const runner = rs.lengths.find(l => l <= Dc - t - rs.rearClear) || 0;
    const dr = C.build.drawer;

    const doorSet = new Set(state.doors || []);
    const drawerSet = new Set(state.drawers || []);
    const rows = [];
    for (let r = 0; r < R; r++) {
      const ratios = rowRatios(style, n, r, R, random);
      const free = Wi - (ratios.length - 1) * t;
      const sum = ratios.reduce((a, b) => a + b, 0);
      const y0 = levels[r] + t, hh = heights[r];
      const cells = [];
      const dividers = [];
      let x = 0;
      ratios.forEach((q, j) => {
        const w = free * q / sum;
        const key = r + '-' + j;
        const canDrawer = !!runner && hh <= dr.maxHeight && w >= dr.minWidth && w <= dr.maxWidth;
        const front = drawerSet.has(key) && canDrawer ? 'drawer' : doorSet.has(key) ? 'door' : null;
        cells.push({ key, r, j, x0: t + x, x1: t + x + w, y0, y1: y0 + hh, w, h: hh, canDrawer, front,
          door: front === 'door', pair: front === 'door' && w > C.build.doorPairOver, rail: r === hangRow });
        x += w;
        if (j < ratios.length - 1) { dividers.push(t + x); x += t; }   // left edge of divider (body coords)
      });
      rows.push({ r, y0, y1: y0 + hh, h: hh, cells, dividers, hang: r === hangRow });
    }
    const all = rows.flatMap(r => r.cells);
    const doors = all.filter(c => c.front === 'door').map(c => c.key);
    const drawers = all.filter(c => c.front === 'drawer').map(c => c.key);

    // Wall-hung units float above the floor in the preview
    const lift = prod.wall ? Math.max(350, 1450 - H) : 0;

    const warnings = [];
    const maxSpan = Math.max(...all.map(c => c.w));
    if (maxSpan > prod.limits.maxSpan) warnings.push(tr('Widest bay is {w} cm — shelves over {m} cm may sag under load. Increase density.', { w: Math.round(maxSpan / 10), m: prod.limits.maxSpan / 10 }));
    if (W > material.sheet[0] - 2 * C.build.trim) warnings.push(tr('Width exceeds a single {mat} sheet. Reduce width or split into two units.', { mat: tr(material.short) }));
    if (!hasBack && H > 1600) warnings.push(tr('Without back panels the unit is braced only at its ends. For a unit this tall we recommend back panels.'));
    const smallBay = Math.min(...all.map(c => c.w));
    if (smallBay < 120) warnings.push(tr('Some bays are only {w} cm wide. Reduce density.', { w: Math.round(smallBay / 10) }));
    const diagonal = Math.ceil(Math.sqrt(H * H + D * D) / 10);
    if (!prod.wall && diagonal + 2 > 245) warnings.push(tr('It is built lying down and then stood up, so the ceiling must be at least {c} cm high.', { c: diagonal + 2 }));

    return { state, product: prod, material, color, style, t, backT, hasBack, baseKind, W, H, D, base, Hb, Wi, R, h, heights, levels, hangRow,
      n, rows, runner, lift, doors, drawers, warnings, rowRange: range };
  }

  MJERA.layout = { build, rowRange, baseHeight, product };
})();
