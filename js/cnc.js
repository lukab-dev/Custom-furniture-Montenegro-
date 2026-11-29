/*
 * Machine files for the workshop.
 *
 * Workflow: the nesting CNC cuts the sheets and the part labels are stuck on. At the
 * drilling machine (Vitap, TpaCAD control) the operator scans the label's barcode, the
 * machine opens the program with that name and drills the part.
 *
 *  - barcode text = program name = file name without .tcn, e.g. "MJ-4K2Q9A-H1"
 *  - one TpaCAD program (.tcn) per part, holes programmed by diameter (no tool numbers),
 *    so the machine picks its own drill for each diameter from its tool table.
 *
 * TCN piece geometry (TpaCAD interface spec): origin at the left-front-bottom corner,
 * X along the length (DL), Y across from the front edge (DH), Z up through the thickness (DS).
 * Faces: 1 top, 2 bottom, 3 front edge, 4 right end (X = DL), 5 back edge, 6 left end (X = 0).
 * Our hole data already uses X along L from end 0 and Y from the reference edge, so face
 * holes map straight onto faces 1/2; which one depends on which side faces +Z.
 */
(function () {
  const r2 = v => Math.round(v * 100) / 100;

  // ---------- Code 128 (set B) as SVG ----------
  const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');

  // Returns { svg, modules }. Height and module width in mm.
  function code128(text, { module = 0.33, height = 8 } = {}) {
    const vals = [104];                                   // START B
    for (const ch of String(text)) {
      const c = ch.charCodeAt(0);
      vals.push(c >= 32 && c < 127 ? c - 32 : 31);        // unsupported chars become "?"
    }
    vals.push(vals.reduce((s, v, i) => s + v * (i || 1), 0) % 103, 106);   // checksum, STOP
    const quiet = 10;
    let x = quiet, bars = '';
    vals.forEach(v => C128[v].split('').forEach((w, i) => {
      w = +w;
      if (i % 2 === 0) bars += `M${x} 0h${w}v1h-${w}z`;
      x += w;
    }));
    const modules = x + quiet;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${modules} 1" preserveAspectRatio="none" width="${r2(modules * module)}mm" height="${height}mm" shape-rendering="crispEdges"><path d="${bars}" fill="#000"/></svg>`;
    return { svg, modules };
  }

  // ---------- TpaCAD programs ----------
  const programName = (code, part) => `${code}-${part.id}`;

  // Which real face (1–6) a hole is on, and its X/Y in that face's own system.
  function place(part, h) {
    const f = h.face;
    if (/^edge end 0/.test(f)) return { face: 6, x: h.y, y: part.T / 2 };
    if (/^edge end 1/.test(f)) return { face: 4, x: h.y, y: part.T / 2 };
    let face;
    if (f === 'top') face = 1;
    else if (f === 'underside' || f === 'rear') face = 2;   // backs: X right, Y up, so +Z is the inside
    else if (/^left face/.test(f)) face = 1;                 // verticals: X up, Y towards the back, so +Z points left
    else if (/^right face/.test(f)) face = 2;
    else if (f === 'inside') face = part.kind === 'door' && part.side === 'right' ? 2 : 1;   // right leaf: Y runs from its right-hand hinge edge
    else face = 1;                                           // 'front', 'inner'
    return { face, x: h.x, y: h.y };
  }

  function depthOf(part, h) {
    if (typeof h.depth === 'number') return h.depth;
    return part.T + 1;                                       // through holes: 1 mm into the spoilboard
  }

  function tcn(part, name, note) {
    const sides = {};
    part.holes.forEach(h => {
      const p = place(part, h);
      (sides[p.face] = sides[p.face] || []).push(
        `W#81{ ::WTp #1002=${h.d} #1=${r2(p.x)} #2=${r2(p.y)} #3=${-r2(depthOf(part, h))} #8015=0 #1001=1 }W`);
    });
    const lines = [
      'TPA\\ALBATROS\\EDICAD\\01.00',
      `$=${name} ${part.name} ${part.L}x${part.Wd}x${part.T}${note ? ' ' + note : ''}`,
      `::UNm DL=${part.L} DH=${part.Wd} DS=${part.T}`
    ];
    Object.keys(sides).sort().forEach(k => lines.push(`SIDE#${k}{`, ...sides[k], '}SIDE'));
    return lines.join('\r\n') + '\r\n';
  }

  // { 'MJ-XXXX-H1.tcn': text, … } for every part that has holes
  function vitapFiles(model, code) {
    const out = {};
    model.cut.parts.forEach(p => {
      if (!p.holes.length) return;
      const name = programName(code, p);
      out[name + '.tcn'] = tcn(p, name);
    });
    return out;
  }

  // ---------- DXF per part, for the nesting CNC (Poyraz Vigor) ----------
  // Top view of the part as it lies face 1 up: X along L (the grain), Y from the reference edge.
  // Layers: CUT_T<thickness> = outline to cut through; DRILL_D<dia>_Z<depth> = vertical holes from
  // the top (face 1 holes, plus through holes from any face). Edge holes stay on the Vitap.
  // The nesting software places the parts itself (router gaps differ from our saw kerf).
  const fmt = v => String(r2(v));
  function dxf(part, name) {
    const ents = [], layers = new Set();
    const cut = 'CUT_T' + fmt(part.T);
    layers.add(cut);
    ents.push('0', 'POLYLINE', '8', cut, '66', '1', '70', '1', '10', '0', '20', '0', '30', '0');
    [[0, 0], [part.L, 0], [part.L, part.Wd], [0, part.Wd]].forEach(([x, y]) =>
      ents.push('0', 'VERTEX', '8', cut, '10', fmt(x), '20', fmt(y), '30', '0'));
    ents.push('0', 'SEQEND', '8', cut);
    part.holes.forEach(h => {
      const p = place(part, h);
      const through = typeof h.depth !== 'number';
      if (p.face > 2 || (p.face === 2 && !through)) return;
      const layer = `DRILL_D${fmt(h.d).replace('.', '_')}_Z${through ? 'THRU' : fmt(h.depth).replace('.', '_')}`;
      layers.add(layer);
      ents.push('0', 'CIRCLE', '8', layer, '10', fmt(p.x), '20', fmt(p.y), '30', '0', '40', fmt(h.d / 2));
    });
    const out = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4',
      '9', '$EXTMIN', '10', '0', '20', '0', '30', '0', '9', '$EXTMAX', '10', fmt(part.L), '20', fmt(part.Wd), '30', '0', '0', 'ENDSEC',
      '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(layers.size)];
    layers.forEach(l => out.push('0', 'LAYER', '2', l, '70', '0', '62', l.startsWith('CUT') ? '7' : '1', '6', 'CONTINUOUS'));
    out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...ents, '0', 'ENDSEC', '0', 'EOF');
    return out.join('\r\n') + '\r\n';
  }

  // { 'MJ-XXXX-H1.dxf': text, … } for every part (including parts without holes)
  function vigorFiles(model, code) {
    const out = {};
    model.cut.parts.forEach(p => { const name = programName(code, p); out[name + '.dxf'] = dxf(p, name); });
    return out;
  }

  MJERA.cnc = { code128, programName, tcn, vitapFiles, dxf, vigorFiles, place };
})();
