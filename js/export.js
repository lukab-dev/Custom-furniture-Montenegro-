/*
 * Builds the DIY "cut-file package" and order summaries.
 */
(function () {
  const C = MJERA.config;
  const t = (...a) => MJERA.t(...a);
  const csvCell = v => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

  function cutlistCsv(model) {
    const { design, cut } = model;
    const rows = [['Part IDs', 'Part', 'Qty', 'Length (mm, grain)', 'Width (mm)', 'Thickness (mm)', 'Material', 'Colour', 'Grain matters', 'Edge banding', 'Rotate allowed'].map(x => t(x))];
    MJERA.cutlist.grouped(cut).forEach(g => {
      const mat = t(g.group === 'back' ? design.material.back.name : design.material.name);
      rows.push([g.ids.join(' '), t(g.name), g.qty, g.L, g.Wd, g.T, mat, t(design.color.name),
        t(cut.grain ? 'yes' : 'no'), g.edges.join(' + ') || '-', t(cut.grain ? 'no' : 'yes')]);
    });
    return csv(rows);
  }

  function drillingCsv(model) {
    const rows = [['Part ID', 'Part', 'Face', 'X (mm along length)', 'Y (mm from front / hinge edge)', 'Diameter (mm)', 'Depth (mm)', 'Purpose'].map(x => t(x))];
    model.cut.parts.forEach(p => p.holes.forEach(h => rows.push(h.op === 'groove'
      ? [p.id, t(p.name), t(h.face), h.x0 + ' → ' + h.x1, h.y, t('groove {w}', { w: h.w }), h.depth, t(h.use)]
      : [p.id, t(p.name), t(h.face), h.x, h.y, h.d, t(String(h.depth)), t(h.use)])));
    return csv(rows);
  }

  function hardwareCsv(model) {
    return csv([[t('Item'), t('Maker / system'), t('Article no.'), t('Qty')]].concat(model.cut.hardware.map(h =>
      [t(h.name, h.vars), h.maker, [h.article, h.verify ? t('(check)') : ''].filter(Boolean).join(' '), h.qty])));
  }

  function sheetsSvg(model) {
    // stack all sheets vertically in one printable SVG
    const svgs = [];
    model.nest.forEach(g => g.sheets.forEach(s => svgs.push({ s, label: g.label })));
    let y = 0; const W = Math.max(...svgs.map(o => o.s.size[0])) + 40;
    const body = svgs.map((o, i) => {
      const inner = MJERA.preview.sheet(o.s, i, o.label).replace('<svg ', `<svg x="0" y="${y}" width="${o.s.size[0] + 40}" height="${o.s.size[1] + 90}" `);
      y += o.s.size[1] + 140;
      return inner;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W / 4}mm" height="${y / 4}mm"><rect width="100%" height="100%" fill="#fff"/>${body}</svg>`;
  }

  function summaryText(model, withPrice) {
    const { state, design, cut, price, nest } = model;
    const style = C.styles.find(s => s.id === design.style);
    const lines = [
      t('{brand} {product} — {style}', { brand: C.brand, product: t(design.product.name), style: t(style.name) }),
      t('Outer size: {w} × {h} × {d} cm (W × H × D)', { w: state.width, h: state.height, d: state.depth }),
      t('Material: {m}, {c}', { m: t(design.material.name), c: t(design.color.name) }),
      t('Rows: {r} · Bays: {b} · Doors: {d} · Drawers: {w}', { r: design.R, b: design.rows.reduce((n, r) => n + r.cells.length, 0), d: cut.parts.filter(p => p.kind === 'door').length, w: cut.drawers }),
      t('Back panels: {yes} · Base: {base}', { yes: t(design.hasBack ? 'yes' : 'no'), base: t(design.product.wall ? 'Wall-hung' : { none: 'None', plinth: 'Plinth', legs: 'Legs' }[design.baseKind]) }),
      t('Panels: {p} · Sheets: {s} · Holes: {h}', { p: cut.parts.length, s: nest.reduce((n, g) => n + g.sheets.length, 0), h: cut.holes })
    ];
    if (withPrice) {
      lines.push(t('Made & checked: €{x}', { x: price.made }), t('Delivery ({zone}): €{x}', { zone: t(price.zone.name), x: price.delivery }));
      if (state.assembly) lines.push(t('Assembly: €{x}', { x: price.assembly }));
      lines.push(t('Estimated total: €{x} incl. VAT', { x: price.total }));
    }
    lines.push(t('Design link: {url}', { url: MJERA.app.shareUrl() }));
    return lines.join('\n');
  }

  function readme(model) {
    const b = C.build;
    return [
      summaryText(model, false), '',
      t('FILES'),
      '  cutlist.csv          ' + t('panel list, grouped. Length is along the grain.'),
      '  drilling.csv         ' + t('every hole per part ID. X along length from end 0, Y from front edge.'),
      '  hardware.csv         ' + t('screws, hinges, push-to-open units, runners, legs, with article numbers.'),
      '  sheets.svg           ' + t('nesting layout for each stock sheet (open in a browser or Inkscape).'),
      '  front-elevation.svg  ' + t('where each part ID goes.'),
      '  assembly-manual.html ' + t('step-by-step manual for this exact design (open in a browser, print or save as PDF).'),
      '  labels.html          ' + t('part stickers: ID, package, FRONT and LEFT/BOTTOM arrows.'),
      '  project.json         ' + t('re-open this design on the website.'),
      '  cnc/*.dxf            ' + t('one DXF per part face with machining (R12, mm). File name = part ID + face.'), '',
      t('CNC FILES'),
      '  ' + t('Each DXF shows the part looking at that face, with end 0 (LEFT / BOTTOM on the sticker) on the left. On the second face (underside, left face, front) the drawing is turned over, so the reference edge is at the top. The reference edge is labelled in each file.'),
      '  ' + t('Layers: OUTLINE = finished part. DRILL_D{d}_Z{z} = vertical hole, diameter d, depth z mm (THRU = through, CSK = countersunk). HDRILL_D{d}_Z{z} = horizontal boring into the panel end, drawn as a line from the edge. GROOVE_W{w}_Z{z} = groove to pocket. LABEL = text only.'),
      '  ' + t('Edge boring needs a machine with horizontal drills or a boring machine. A flat-bed router can do everything else.'),
      '  ' + t('Holes marked "check spec" in drilling.csv (runner, push-to-open, rail support pilots) follow the hardware spec in the code. Check them against your fittings on the first build.'), '',
      t('CONSTRUCTION'),
      '  ' + t('Board {t} mm, saw kerf {k} mm, sheet trim {tr} mm each side.', { t: b.t, k: b.kerf, tr: b.trim }),
      '  ' + t('Bottom, shelves and top run the full width. Each row has its own end panels and dividers standing between two shelves.'),
      '  ' + t('End panel joints: 2 dowels Ø8 + Minifix 15 cam lock(s); cam on the inside face, bolt in the shelf. Divider joints: dowels only.'),
      '  ' + t('The back (or the end braces when there is no back) overlays the carcass, so carcass parts are shallower by its thickness.'),
      '  ' + t('Drilling X runs from end 0 (LEFT end of shelves, BOTTOM end of verticals). Y is measured from the FRONT edge (from the bottom edge on back panels).'),
      '  ' + t('Hardware: {brand}. Articles marked (check) in hardware.csv still need confirming with the supplier.', { brand: model.cut.hw.brand }),
      '  ' + t('Hinge plate holes assume inset clip-on hinges (37 mm system line + door thickness). Check against your hinge spec.'),
      '  ' + t('Bays wider than {w} mm get a pair of doors. The right leaf hinges on the right wall, 16 mm higher than the left.', { w: b.doorPairOver }),
      '  ' + (model.cut.hw.runner === 'under'
        ? t('Drawers: inset front screwed to a glued box on undermount runners. Inside box width = bay − {d} mm, box length = runner length − {l} mm. The bottom sits in a groove {r} mm up from the lower edge; the box back stands on the bottom. Drill the rear-hook holes in the box back with the runner maker\'s jig. On drawer parts, Y is measured from the bottom edge. Check against your runner spec.', { d: MJERA.hardware.spec('runner').innerDeduct, l: MJERA.hardware.spec('runner').lengthDeduct, r: MJERA.hardware.spec('runner').bottomRecess })
        : t('Drawers: inset front screwed to a glued box (sides, box front and back, bottom screwed on from below). Box width = bay − {g} mm for side-mounted full-extension runners. On drawer parts, Y is measured from the bottom edge. Check against your runner spec.', { g: 2 * MJERA.hardware.spec('runner').sideGap })), '',
      t('ASSEMBLY: see assembly-manual.html. In short: build face-down next to the wall, bottom towards the wall, one row at a time from the bottom; lock the cams; screw on the back; stand it up; fix it to the wall.'), '',
      t('Built with {brand} — cut, drilled and delivered in Montenegro if you would rather not.', { brand: C.brand })
    ].join('\r\n');
  }

  function files(model) {
    return {
      'cutlist.csv': cutlistCsv(model),
      'drilling.csv': drillingCsv(model),
      'hardware.csv': hardwareCsv(model),
      'sheets.svg': sheetsSvg(model),
      'front-elevation.svg': MJERA.preview.unit(model.design, model.cut, { labels: true, dims: true }),
      'assembly-manual.html': MJERA.manual.manualHtml(model),
      'labels.html': MJERA.manual.labelsHtml(model),
      'project.json': JSON.stringify({ app: 'mjera', version: 2, design: model.state }, null, 2),
      'README.txt': readme(model),
      ...Object.fromEntries(Object.entries(MJERA.dxf.files(model.cut)).map(([n, c]) => ['cnc/' + n, c]))
    };
  }

  function download(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function downloadPackage(model) {
    const f = files(model);
    const stamp = `mjera-${model.design.product.id}-${model.state.width}x${model.state.height}x${model.state.depth}`;
    if (window.JSZip) {
      const zip = new JSZip();
      const dir = zip.folder(stamp);
      Object.entries(f).forEach(([n, c]) => dir.file(n, c));
      download(stamp + '.zip', await zip.generateAsync({ type: 'blob' }));
    } else {
      Object.entries(f).forEach(([n, c], i) => setTimeout(() => download(`${stamp}-${n}`, c), i * 300));
    }
  }

  MJERA.exporter = { files, downloadPackage, summaryText, download };
})();
