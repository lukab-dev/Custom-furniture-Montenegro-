/*
 * CNC export: one DXF (R12, millimetres) per part face that has machining.
 *
 * Each file shows the part as you see it looking at that face, with end 0 (the LEFT / BOTTOM end
 * on the part sticker) on the left. The reference edge (y = 0 in drilling.csv: front edge, hinge
 * edge on doors, bottom edge on backs and drawer parts) is labelled. On the "second" face of a
 * part (underside, left face, front) the drawing is flipped over the long axis, so the reference
 * edge is at the top, just as the panel lies after you turn it over.
 *
 * Layers (the names carry the machining, which most CAM software can map to tools automatically):
 *   OUTLINE                 finished part outline (L × W)
 *   DRILL_D{d}_Z{depth}     vertical drilling, circle = hole, Z = depth in mm
 *   DRILL_D{d}_THRU[_CSK]   through hole [countersunk on this face]
 *   HDRILL_D{d}_Z{depth}    horizontal boring into the panel end: a line from the edge, as long as the hole is deep
 *   GROOVE_W{w}_Z{depth}    groove: closed rectangle to pocket
 *   LABEL                   part ID, face and reference edge (text only, no machining)
 */
window.MJERA = window.MJERA || {};

(function () {
  // Faces drawn as-is; their opposite faces are drawn flipped.
  const PRIMARY = ['top', 'inside', 'inner', 'rear', 'right face'];
  const SECONDARY = ['underside', 'front', 'left face'];
  const REF_EDGE = { door: 'hinge edge', back: 'bottom edge', brace: 'bottom edge', drawerFront: 'bottom edge', drawerSide: 'bottom edge', drawerEnd: 'bottom edge' };

  const baseFace = f => String(f).replace(/\s*\(.*\)\s*$/, '');            // 'right face (inside)' → 'right face'
  const slug = f => baseFace(f).replace(/\s+/g, '-');
  const num = v => String(Math.round(v * 100) / 100);
  const ascii = s => String(s).normalize('NFD').replace(/[^\x20-\x7e]/g, '');

  function writer() {
    const ents = [];
    const layers = new Set(['OUTLINE', 'LABEL']);
    const g = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) ents.push(String(pairs[i]), String(pairs[i + 1])); };
    return {
      line(layer, x1, y1, x2, y2) { layers.add(layer); g(0, 'LINE', 8, layer, 10, num(x1), 20, num(y1), 30, 0, 11, num(x2), 21, num(y2), 31, 0); },
      rect(layer, x0, y0, x1, y1) { this.line(layer, x0, y0, x1, y0); this.line(layer, x1, y0, x1, y1); this.line(layer, x1, y1, x0, y1); this.line(layer, x0, y1, x0, y0); },
      circle(layer, x, y, d) { layers.add(layer); g(0, 'CIRCLE', 8, layer, 10, num(x), 20, num(y), 30, 0, 40, num(d / 2)); },
      text(x, y, h, s) { g(0, 'TEXT', 8, 'LABEL', 10, num(x), 20, num(y), 30, 0, 40, num(h), 1, ascii(s)); },
      toString() {
        const L = [...layers];
        const color = n => n === 'OUTLINE' ? 7 : n === 'LABEL' ? 8 : n.startsWith('GROOVE') ? 3 : n.startsWith('HDRILL') ? 5 : 1;
        const out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
          '0', 'SECTION', '2', 'TABLES',
          '0', 'TABLE', '2', 'LTYPE', '70', '1', '0', 'LTYPE', '2', 'CONTINUOUS', '70', '0', '3', 'Solid line', '72', '65', '73', '0', '40', '0.0', '0', 'ENDTAB',
          '0', 'TABLE', '2', 'LAYER', '70', String(L.length)];
        L.forEach(n => out.push('0', 'LAYER', '2', n, '70', '0', '62', String(color(n)), '6', 'CONTINUOUS'));
        out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...ents, '0', 'ENDSEC', '0', 'EOF');
        return out.join('\r\n') + '\r\n';
      }
    };
  }

  const drillLayer = h => {
    const dep = String(h.depth);
    if (typeof h.depth === 'number') return `DRILL_D${num(h.d)}_Z${num(h.depth)}`;
    return `DRILL_D${num(h.d)}_THRU${/countersink/.test(dep) ? '_CSK' : ''}`;
  };

  // All DXF files for one part: { 'H1_top.dxf': '…', … }
  function partFiles(p) {
    const faces = new Map();
    const edges = [];
    p.holes.forEach(h => {
      if (String(h.face).startsWith('edge')) { edges.push(h); return; }
      const f = baseFace(h.face);
      if (!faces.has(f)) faces.set(f, []);
      faces.get(f).push(h);
    });
    if (!faces.size && !edges.length) return {};
    if (!faces.size) faces.set('edges', []);   // only horizontal boring
    // Edge boring goes on the face with the most machining
    const edgeFace = [...faces.entries()].sort((a, b) => b[1].length - a[1].length)[0][0];
    const out = {};
    faces.forEach((holes, face) => {
      const flip = SECONDARY.includes(face);
      const Y = y => flip ? p.Wd - y : y;
      const w = writer();
      w.rect('OUTLINE', 0, 0, p.L, p.Wd);
      holes.forEach(h => {
        if (h.op === 'groove') w.rect(`GROOVE_W${num(h.w)}_Z${num(h.depth)}`, h.x0, Y(h.y), h.x1, Y(h.y + h.w));
        else w.circle(drillLayer(h), h.x, Y(h.y), h.d);
      });
      if (face === edgeFace) edges.forEach(h => {
        const dir = h.x > p.L / 2 ? -1 : 1;
        w.line(`HDRILL_D${num(h.d)}_Z${num(h.depth)}`, h.x, Y(h.y), h.x + dir * h.depth, Y(h.y));
      });
      const ref = REF_EDGE[p.kind] || 'front edge';
      const th = Math.max(8, Math.min(20, p.Wd / 12));
      w.text(0, -th * 1.8, th, `${p.id} ${p.name} - ${p.L} x ${p.Wd} x ${p.T} mm - face: ${face}${flip ? ' (turned over)' : ''}`);
      w.text(0, flip ? p.Wd + th * 0.6 : -th * 3.4, th * 0.7, `REF ${ref.toUpperCase()} (y=0) ${flip ? 'at top' : 'at bottom'} - END 0 (LEFT/BOTTOM) at left`);
      out[`${p.id}_${slug(face)}.dxf`] = w.toString();
    });
    return out;
  }

  function files(cut) {
    return cut.parts.reduce((all, p) => Object.assign(all, partFiles(p)), {});
  }

  MJERA.dxf = { files, partFiles };
})();
