/*
 * SVG renderers: perspective front view of a design, sheet layouts.
 */
(function () {
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, amt) {                 // amt -1..1 (neg = darker)
    const [r, g, b] = hexToRgb(hex);
    const f = v => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  }
  let uid = 0;
  const n1 = v => Math.round(v * 10) / 10;
  const pts = arr => arr.map(p => n1(p[0]) + ',' + n1(p[1])).join(' ');

  // A colour that reads on top of c: darker on light boards, lighter on dark ones
  function mark(hex) {
    const [r, g, b] = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 90 ? shade(hex, 0.3) : shade(hex, -0.28);
  }

  /**
   * Front view with perspective interiors.
   * opts: { interactive, dims, labels, mini, person }
   */
  function unit(design, cut, opts = {}) {
    const { W, H, D, t, base, rows, R, levels, color, material, lift } = design;
    const c = color.hex;
    const ply = material.id === 'ply';
    const edge = ply ? (color.edge || '#d6b886') : c;
    const top = H + lift;                     // highest point above the floor
    const pad = opts.mini ? 40 : Math.max(W, top) * 0.14;
    const PX = -420;                          // person stands left of the unit (centre x, mm)
    const left = opts.person ? Math.min(-pad, PX - 300) : -pad;
    const vbY = opts.person ? Math.min(-pad, top - 1800) : -pad;   // keep the person's head in view
    const vbX = left, vbW = W + pad - left, vbH = top + (opts.mini ? 70 : pad * 0.6) - vbY;
    const Y = y => top - y;                   // floor coords -> svg
    const f = 2400, k = f / (f + D);
    const vx = W / 2, vy = Math.min(1550, top + 600);   // eye height: low furniture is seen from above
    const toBack = (x, y) => [vx + (x - vx) * k, vy + (y - vy) * k];
    const line = mark(c);

    const P = 's' + (++uid) + '_';
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n1(vbX)} ${n1(vbY)} ${n1(vbW)} ${n1(vbH)}" class="shelf-svg" role="img" aria-label="${MJERA.t('Preview {w} by {h} by {d} cm', { w: W / 10, h: H / 10, d: D / 10 })}">`);
    out.push('<defs>');
    if (ply) {
      out.push(`<pattern id="${P}plyH" width="40" height="6" patternUnits="userSpaceOnUse"><rect width="40" height="6" fill="${edge}"/><rect y="2.4" width="40" height="1.2" fill="${shade(edge.startsWith('#') ? edge : '#d6b886', -0.2)}"/></pattern>`);
      out.push(`<pattern id="${P}plyV" width="6" height="40" patternUnits="userSpaceOnUse"><rect width="6" height="40" fill="${edge}"/><rect x="2.4" width="1.2" height="40" fill="${shade(edge.startsWith('#') ? edge : '#d6b886', -0.2)}"/></pattern>`);
    }
    out.push(`<filter id="${P}blur" x="-20%" y="-300%" width="140%" height="700%"><feGaussianBlur stdDeviation="${lift ? 38 : 20}"/></filter>`);
    out.push(`<linearGradient id="${P}sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".06"/></linearGradient>`);
    if (color.grain) out.push(`<pattern id="${P}grain" width="150" height="600" patternUnits="userSpaceOnUse"><g fill="none" stroke="${shade(c, -0.3)}" stroke-width="1.6"><path d="M9 0v600" opacity=".22"/><path d="M31 0v600" opacity=".12"/><path d="M48 0c6 200-6 400 0 600" opacity=".2"/><path d="M77 0v600" opacity=".1"/><path d="M96 0c-5 220 5 380 0 600" opacity=".24"/><path d="M121 0v600" opacity=".14"/><path d="M139 0v600" opacity=".2"/></g></pattern>`);
    out.push('</defs>');
    // finish layers on a flat face: wood grain (where the decor has one) and a soft diagonal light
    const finish = (x, y, w, hh) => (color.grain ? `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(hh)}" fill="url(#${P}grain)"/>` : '') +
      `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(hh)}" fill="url(#${P}sheen)"/>`;

    out.push(`<ellipse cx="${W / 2}" cy="${Y(0) + 4}" rx="${n1(W * (lift ? 0.42 : 0.5))}" ry="${Math.max(16, D * 0.07)}" fill="#000" opacity="${lift ? '.1' : '.26'}" filter="url(#${P}blur)"/>`);
    // Wall-hung: a soft shadow on the wall below the unit
    if (lift) out.push(`<rect x="${n1(W * 0.04)}" y="${Y(lift) - 10}" width="${n1(W * 0.92)}" height="${n1(Math.min(80, D * 0.3))}" fill="#000" opacity=".16" filter="url(#${P}blur)"/>`);

    // Person for scale (1.75 m)
    if (opts.person) {
      const half = [[45, 1505], [180, 1440], [228, 1370], [252, 1010], [222, 815], [190, 815], [192, 1000], [168, 1270],
        [158, 960], [140, 520], [128, 70], [150, 0], [40, 0], [44, 70], [24, 860], [0, 885]];
      const body = half.concat(half.slice().reverse().map(([x, y]) => [-x, y]));
      out.push(`<g fill="#c9c9c6" opacity=".7"><ellipse cx="${PX}" cy="${Y(1638)}" rx="92" ry="112"/>` +
        `<polygon points="${pts(body.map(([x, y]) => [PX + x, Y(y)]))}"/></g>`);
    }

    // Base
    if (design.baseKind === 'plinth') {
      out.push(`<rect x="40" y="${Y(base)}" width="${W - 80}" height="${base}" fill="${shade(c, -0.35)}"/>`);
    } else if (design.baseKind === 'legs') {
      const xs = W > 1200 ? [60, W / 2 - 15, W - 90] : [60, W - 90];
      xs.forEach(x => out.push(`<rect x="${n1(x)}" y="${Y(base)}" width="30" height="${base}" rx="3" fill="#2b2b2b"/>`));
    }

    const by = y => y + base + lift;          // body -> floor coords
    // Top face, visible when the eye is above the unit
    if (vy > top) {
      const tl = toBack(0, top), trr = toBack(W, top);
      out.push(`<polygon points="${pts([[0, Y(top)], [W, Y(top)], [trr[0], Y(trr[1])], [tl[0], Y(tl[1])]])}" fill="${shade(c, 0.16)}"/>`);
    }
    // Compartments with perspective interiors
    let clipId = 0;
    rows.forEach(row => row.cells.forEach(cell => {
      const x0 = cell.x0, x1 = cell.x1, y0 = by(cell.y0), y1 = by(cell.y1);
      const cw = x1 - x0, ch = y1 - y0;
      const g = 2;
      if (!cell.front) {
        const b00 = toBack(x0, y0), b10 = toBack(x1, y0), b11 = toBack(x1, y1), b01 = toBack(x0, y1);
        const id = P + 'c' + (clipId++);
        const sv = p => [p[0], Y(p[1])];
        out.push(`<clipPath id="${id}"><rect x="${n1(x0)}" y="${n1(Y(y1))}" width="${n1(cw)}" height="${n1(ch)}"/></clipPath>`);
        out.push(`<g clip-path="url(#${id})">`);
        const backFill = design.hasBack ? shade(c, -0.16) : '#e9e7e2';
        out.push(`<polygon points="${pts([b00, b10, b11, b01].map(sv))}" fill="${backFill}"/>`);
        out.push(`<polygon points="${pts([[x0, y0], [x1, y0], b10, b00].map(sv))}" fill="${shade(c, 0.06)}"/>`);   // floor
        out.push(`<polygon points="${pts([[x0, y1], [x1, y1], b11, b01].map(sv))}" fill="${shade(c, -0.32)}"/>`);  // ceiling
        out.push(`<polygon points="${pts([[x0, y0], [x0, y1], b01, b00].map(sv))}" fill="${shade(c, -0.1)}"/>`);   // left wall
        out.push(`<polygon points="${pts([[x1, y0], [x1, y1], b11, b10].map(sv))}" fill="${shade(c, -0.2)}"/>`);   // right wall
        if (cell.rail) {                        // wardrobe rail with a few hangers
          const ry = y1 - 70, rk = f / (f + D * 0.5);
          const rx = x => vx + (x - vx) * rk, rY = Y(vy + (ry - vy) * rk);
          out.push(`<line x1="${n1(rx(x0))}" y1="${n1(rY)}" x2="${n1(rx(x1))}" y2="${n1(rY)}" stroke="#8d9299" stroke-width="14" stroke-linecap="round"/>`);
          const nH = Math.max(2, Math.floor(cw / 170));
          for (let i = 0; i < nH; i++) {
            const hx = rx(x0 + cw * (i + 0.5) / nH), hw = 34 + (i % 2) * 8;
            out.push(`<path d="M${n1(hx)} ${n1(rY)} v26 l${-hw} 46 h${2 * hw} l${-hw} -46" fill="none" stroke="${line}" stroke-opacity=".55" stroke-width="5" stroke-linejoin="round"/>`);
          }
        }
        out.push('</g>');
      } else if (cell.front === 'drawer') {
        out.push(`<rect x="${n1(x0)}" y="${n1(Y(y1))}" width="${n1(cw)}" height="${n1(ch)}" fill="${shade(c, -0.4)}"/>`);
        out.push(`<rect x="${n1(x0 + g)}" y="${n1(Y(y1) + g)}" width="${n1(cw - 2 * g)}" height="${n1(ch - 2 * g)}" fill="${shade(c, 0.04)}"/>` + finish(x0 + g, Y(y1) + g, cw - 2 * g, ch - 2 * g));
        const hw = Math.min(160, cw * 0.3);
        out.push(`<rect x="${n1((x0 + x1) / 2 - hw / 2)}" y="${n1(Y(y1) + Math.min(34, ch * 0.2))}" width="${n1(hw)}" height="6" rx="3" fill="${line}"/>`);
      } else {
        out.push(`<rect x="${n1(x0)}" y="${n1(Y(y1))}" width="${n1(cw)}" height="${n1(ch)}" fill="${shade(c, -0.4)}"/>`);
        const leaves = cell.pair ? [[x0 + g, (cw - 3 * g) / 2, 'r'], [x0 + 2 * g + (cw - 3 * g) / 2, (cw - 3 * g) / 2, 'l']] : [[x0 + g, cw - 2 * g, 'r']];
        const hh = Math.min(220, ch * 0.24);
        leaves.forEach(([lx, lw, grip]) => {
          out.push(`<rect x="${n1(lx)}" y="${n1(Y(y1) + g)}" width="${n1(lw)}" height="${n1(ch - 2 * g)}" fill="${shade(c, 0.03)}"/>` + finish(lx, Y(y1) + g, lw, ch - 2 * g));
          const gx = grip === 'r' ? lx + lw - 26 : lx + 20;
          out.push(`<rect x="${n1(gx)}" y="${n1(Y(y1) + (ch - hh) / 2)}" width="6" height="${n1(hh)}" rx="3" fill="${line}"/>`);
        });
      }
    }));

    // Panel front edges
    const panel = (x, y, w, hh, vertical) => {
      const fill = ply ? `url(#${P}${vertical ? 'plyV' : 'plyH'})` : c;
      out.push(`<rect x="${n1(x)}" y="${n1(Y(y + hh))}" width="${n1(w)}" height="${n1(hh)}" fill="${fill}"/>`);
    };
    // Horizontals run the full width; ends and dividers are separate per row
    rows.forEach(row => [0, ...row.dividers, W - t].forEach(dx => panel(dx, by(row.y0), t, row.y1 - row.y0, true)));
    for (let i = 0; i <= R; i++) panel(0, by(levels[i]), W, t, false);
    // subtle outline
    out.push(`<rect x="0" y="${Y(top)}" width="${W}" height="${H - base}" fill="none" stroke="${shade(c, -0.35)}" stroke-opacity=".35" stroke-width="1.2"/>`);

    // Click targets
    if (opts.interactive) {
      rows.forEach(row => row.cells.forEach(cell => {
        const next = !cell.front ? 'Add door' : cell.front === 'door' && cell.canDrawer ? 'Change to drawer' : 'Remove front';
        out.push(`<rect class="hit${cell.front ? ' has-door' : ''}" data-key="${cell.key}" x="${n1(cell.x0)}" y="${n1(Y(by(cell.y1)))}" width="${n1(cell.x1 - cell.x0)}" height="${n1(cell.h)}"><title>${MJERA.t(next)}</title></rect>`);
      }));
    }

    // Resize handles (drag to change width / height)
    if (opts.interactive) {
      const r = Math.max(W, top) * 0.03;
      const handle = (k, cx, cy) => {
        const a = r * 0.55, b = r * 0.15, s2 = r * 0.33;
        const tri = k === 'w'
          ? [[[cx - a, cy], [cx - b, cy - s2], [cx - b, cy + s2]], [[cx + a, cy], [cx + b, cy - s2], [cx + b, cy + s2]]]
          : [[[cx, cy - a], [cx - s2, cy - b], [cx + s2, cy - b]], [[cx, cy + a], [cx - s2, cy + b], [cx + s2, cy + b]]];
        out.push(`<g class="handle" data-handle="${k}"><title>${MJERA.t(k === 'w' ? 'Drag to change width' : 'Drag to change height')}</title>` +
          `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r * 2)}" fill="transparent"/>` +
          `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(r)}" fill="#fff" stroke="#0c0c0d" stroke-width="${n1(r * 0.1)}"/>` +
          tri.map(q => `<polygon points="${pts(q)}" fill="#0c0c0d"/>`).join('') + '</g>');
      };
      handle('w', W, Y(lift + base + (H - base) / 2));
      handle('h', W / 2, Y(top));
    }

    // Part labels (technical drawing)
    if (opts.labels && cut) {
      const fs = Math.max(22, Math.min(W, H) * 0.028);
      const label = (x, y, txt, rot) => out.push(`<text x="${n1(x)}" y="${n1(Y(y))}" font-size="${n1(fs)}" font-family="Inter,Arial,sans-serif" font-weight="600" fill="#c0392b" text-anchor="middle" dominant-baseline="middle"${rot ? ` transform="rotate(-90 ${n1(x)} ${n1(Y(y))})"` : ''}>${txt}</text>`);
      const cellOf = key => rows.flatMap(r => r.cells).find(x => x.key === key);
      cut.parts.forEach(p => {
        if (p.kind === 'horizontal') label(W / 2, by(levels[p.level] + t / 2) + fs * 0.6, p.id);
        if (p.kind === 'divider' || p.kind === 'end') label(p.x + t / 2, by(rows[p.row].y0 + (rows[p.row].y1 - rows[p.row].y0) / 2), p.id, true);
        if (p.kind === 'door') { const cl = cellOf(p.cell); const q = cl.pair ? (p.side === 'left' ? 0.25 : 0.75) : 0.5; label(cl.x0 + (cl.x1 - cl.x0) * q, by((cl.y0 + cl.y1) / 2), p.id); }
        if (p.kind === 'drawerFront') { const cl = cellOf(p.cell); label((cl.x0 + cl.x1) / 2, by((cl.y0 + cl.y1) / 2), p.id); }
      });
    }

    // Dimensions
    if (opts.dims) {
      const fs = Math.max(26, Math.max(W, top) * 0.032);
      const dc = '#71717a';
      const yy = Y(top) - pad * 0.45;
      out.push(`<g stroke="${dc}" stroke-width="${n1(fs * 0.07)}" fill="none"><line x1="0" y1="${n1(yy)}" x2="${W}" y2="${n1(yy)}"/><line x1="0" y1="${n1(yy - fs * 0.4)}" x2="0" y2="${n1(yy + fs * 0.4)}"/><line x1="${W}" y1="${n1(yy - fs * 0.4)}" x2="${W}" y2="${n1(yy + fs * 0.4)}"/></g>`);
      out.push(`<text x="${W / 2}" y="${n1(yy - fs * 0.45)}" font-size="${n1(fs)}" font-family="Inter,Arial,sans-serif" fill="${dc}" text-anchor="middle">${W / 10} cm</text>`);
      const xx = W + pad * 0.42, ya = Y(top), yb = Y(lift);
      out.push(`<g stroke="${dc}" stroke-width="${n1(fs * 0.07)}" fill="none"><line x1="${n1(xx)}" y1="${ya}" x2="${n1(xx)}" y2="${yb}"/><line x1="${n1(xx - fs * 0.4)}" y1="${ya}" x2="${n1(xx + fs * 0.4)}" y2="${ya}"/><line x1="${n1(xx - fs * 0.4)}" y1="${yb}" x2="${n1(xx + fs * 0.4)}" y2="${yb}"/></g>`);
      out.push(`<text x="${n1(xx + fs * 0.5)}" y="${n1((ya + yb) / 2)}" font-size="${n1(fs)}" font-family="Inter,Arial,sans-serif" fill="${dc}" text-anchor="middle" transform="rotate(90 ${n1(xx + fs * 0.5)} ${n1((ya + yb) / 2)})">${H / 10} cm</text>`);
    }

    out.push('</svg>');
    return out.join('');
  }

  const PART_COLORS = { end: '#d8c3a0', side: '#d8c3a0', horizontal: '#c9d6c3', divider: '#c7d3de', door: '#e3c6bd', drawerFront: '#efc9a8', drawerSide: '#e9dfb4', drawerEnd: '#e9dfb4', drawerBottom: '#e6e0f0', back: '#ddd6ea', brace: '#ddd6ea', plinth: '#d6d2c8' };

  function sheet(s, index, label) {
    const [SL, SW] = s.size;
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -70 ${SL + 40} ${SW + 90}" class="sheet-svg" role="img" aria-label="${MJERA.t('Sheet {n}', { n: index + 1 })}">`);
    out.push(`<text x="0" y="-25" font-size="44" font-family="Inter,Arial,sans-serif" font-weight="600" fill="#2b2a27">${MJERA.t('Sheet {n} · {label} · {w}×{h} mm · {p}% used', { n: index + 1, label, w: SL, h: SW, p: Math.round(s.used * 100) })}</text>`);
    out.push(`<defs><pattern id="w${++uid}" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="30" height="30" fill="#f4f1ea"/><line x1="0" y1="0" x2="0" y2="30" stroke="#ddd6c8" stroke-width="8"/></pattern></defs>`);
    out.push(`<rect x="0" y="0" width="${SL}" height="${SW}" fill="url(#w${uid})" stroke="#8a857b" stroke-width="4"/>`);
    s.placed.forEach(q => {
      const p = q.part;
      const fs = Math.max(18, Math.min(52, Math.min(q.w, q.h) * 0.22));
      out.push(`<rect x="${n1(q.x)}" y="${n1(q.y)}" width="${n1(q.w)}" height="${n1(q.h)}" fill="${PART_COLORS[p.kind] || '#ddd'}" stroke="#5c574e" stroke-width="2.5"/>`);
      const dimTxt = `${p.L}×${p.Wd}`;
      if (q.w > fs * 2 && q.h > fs * 1.2) {
        out.push(`<text x="${n1(q.x + q.w / 2)}" y="${n1(q.y + q.h / 2)}" font-size="${n1(fs)}" font-family="Inter,Arial,sans-serif" font-weight="700" fill="#2b2a27" text-anchor="middle" dominant-baseline="middle">${p.id}</text>`);
        if (q.h > fs * 2.6 && q.w > fs * 5) out.push(`<text x="${n1(q.x + q.w / 2)}" y="${n1(q.y + q.h / 2 + fs * 1.05)}" font-size="${n1(fs * 0.6)}" font-family="Inter,Arial,sans-serif" fill="#4a463f" text-anchor="middle" dominant-baseline="middle">${dimTxt}${q.rot ? ' ↻' : ''}</text>`);
      }
    });
    out.push('</svg>');
    return out.join('');
  }

  MJERA.preview = { unit, shelf: unit, sheet, shade, PART_COLORS };
})();
