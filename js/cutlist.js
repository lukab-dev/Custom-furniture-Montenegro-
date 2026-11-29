/*
 * Panels, drilling, hardware and packing for a design.
 *
 * Construction (knock-down, built face-down row by row, nothing visible from outside):
 *  - Horizontals (bottom, shelves, top) run the full width in one piece.
 *  - Each row has its own verticals: two end panels plus the dividers. They stand between
 *    two horizontals on Ø8 dowels. End panels also get a Minifix 15 cam lock per joint
 *    (cam on the inside face, bolt in the horizontal), which ties the stack together;
 *    dividers are held captive once both shelves around them are locked.
 *  - Back: one overlay back, split on shelf lines when taller than a sheet, pre-drilled so the
 *    screw holes double as a template. Without backs, every row gets an end brace on each side.
 *    Carcass parts are shallower by the back thickness, so the outer depth stays as designed.
 *  - Inset doors: 35 mm clip-on cup hinges (free-swinging) and a push-to-open unit. One door hinged
 *    on the left wall of the bay; bays wider than build.doorPairOver get a pair, the right leaf hinged
 *    on the right wall (its hinges sit 16 mm higher, so plates on both faces of a divider never meet).
 *  - Drawers: inset front screwed to a glued box (two sides, box front and back between them).
 *    Side-mounted runners: thin bottom screwed on from below. Undermount runners (Blum TANDEM):
 *    bottom in a groove 13 mm up, back standing on the bottom, box width from the runner's rule.
 *  - Brand, article numbers, prices and the dimensions above come from js/hardware.js.
 *  - Wardrobes: one rail with two supports in every bay of the hanging row.
 *  - Wall fixing: L-brackets on top of the top shelf for units taller than build.wallFixOver;
 *    wall-hung units use concealed cabinet hangers.
 *
 * Part: { id, name, kind, L (along grain / long axis), Wd, T, group: 'carcass'|'back', edges, holes, pkg }
 * Hole: { face, x (mm along L from end 0 = LEFT/BOTTOM end), y (mm across, from the FRONT edge;
 *         doors: from the hinge edge; back panels, drawer fronts and drawer box parts: from the bottom edge), d, depth, use }
 *         Faces: 'top' / 'underside', 'right face' / 'left face', 'inside' / 'front', 'rear', 'inner',
 *         or 'edge end 0 …' / 'edge end 1 …' for holes drilled into the panel end (horizontal boring).
 * Groove: { op: 'groove', face, x0, x1 (along L), y (lower edge), w (width), depth, use }
 */
(function () {
  const C = MJERA.config;
  const CAM_X = 34;      // Minifix: cam centre from the panel end
  const r1 = v => Math.round(v * 10) / 10;

  // Package numbers printed on labels and in the manual
  const PKG = { horizontal: 1, end: 2, divider: 2, back: 3, brace: 3, door: 4, drawerFront: 4, drawerSide: 4, drawerEnd: 4, drawerBottom: 4, plinth: 5 };
  const PKG_NAMES = { 1: 'Shelves', 2: 'Ends & dividers', 3: 'Back', 4: 'Doors & drawers', 5: 'Base', 6: 'Hardware' };

  // Joint positions across the depth (y from the front edge). A shelf with rows above and below is
  // drilled from both faces, so the joint at the TOP of a row is shifted by JOINT_SHIFT: holes from
  // the top face and the underside never meet inside the board.
  const JOINT_SHIFT = 16;
  function endJoint(depth, top) {
    const s = top ? JOINT_SHIFT : 0;
    const cams = depth <= 330 ? [Math.round(depth / 2) + s] : [Math.round(depth / 3) + s, Math.round(depth * 2 / 3) + s];
    return { dowels: [40 + s, depth - 40 - s], cams };
  }
  function dividerDowels(depth, top) {
    const s = top ? JOINT_SHIFT : 0;
    return depth > 330 ? [40 + s, Math.round(depth / 2) + s, depth - 40 - s] : [40 + s, depth - 40 - s];
  }

  function build(design) {
    const { t, D, Hb, R, rows, levels, material, color, backT, W, H, base } = design;
    const Dc = D - backT;
    const banded = material.edgeBanding;
    const parts = [];
    const counters = {};
    const nextId = p => (counters[p] = (counters[p] || 0) + 1, p + counters[p]);
    const add = part => { part.pkg = PKG[part.kind]; parts.push(part); return part; };
    const hcY = i => levels[i] + t / 2;    // centre line of horizontal i (body coords)
    const along = (a, b, max) => { const n = Math.max(2, Math.ceil((b - a) / max) + 1); return Array.from({ length: n }, (_, q) => a + (b - a) * q / (n - 1)); };
    // Bottom end of a vertical ↔ top face of the horizontal below; top end ↔ underside of the one above.
    const ejB = endJoint(Dc, false), ejT = endJoint(Dc, true);
    const ddB = dividerDowels(Dc, false), ddT = dividerDowels(Dc, true);
    let cams = 0, dowels = 0;

    // Verticals of a row, left to right: [x, kind]
    const rowVerticals = row => [[0, 'end']].concat(row.dividers.map(x => [x, 'divider']), [[W - t, 'end']]);

    // Horizontals (full width). Index i: 0 = bottom … R = top.
    const horizAt = [];
    for (let i = 0; i <= R; i++) {
      const holes = [];
      const drill = (verts, face) => verts.forEach(([vx, kind]) => {
        const x = r1(vx + t / 2);
        const ej = face === 'top' ? ejB : ejT, dd = face === 'top' ? ddB : ddT;
        if (kind === 'end') {
          ej.dowels.forEach(y => holes.push({ face, x, y, d: 8, depth: 12, use: 'dowel (end panel)' }));
          ej.cams.forEach(y => holes.push({ face, x, y, d: 5, depth: 11, use: 'Minifix bolt' }));
        } else {
          dd.forEach(y => holes.push({ face, x, y, d: 8, depth: 12, use: 'dowel (divider)' }));
        }
      });
      if (i < R) drill(rowVerticals(rows[i]), 'top');
      if (i > 0) drill(rowVerticals(rows[i - 1]), 'underside');
      const name = i === 0 ? 'Bottom' : i === R ? 'Top' : 'Shelf';
      horizAt[i] = add({ id: nextId('H'), name, kind: 'horizontal', L: W, Wd: Dc, T: t, group: 'carcass',
        edges: banded ? ['L1 (front)', 'W1 (left)', 'W2 (right)'] : [], holes, level: i });
    }

    // Verticals per row
    const verticalAt = {};
    rows.forEach(row => rowVerticals(row).forEach(([vx, kind]) => {
      const h = row.h;
      const holes = [];
      const ends = [[0, 'end 0 (bottom)', ejB, ddB], [r1(h), 'end 1 (top)', ejT, ddT]];
      if (kind === 'end') {
        const inner = vx === 0 ? 'right face (inside)' : 'left face (inside)';
        ends.forEach(([xe, face, ej]) => {
          ej.dowels.forEach(y => holes.push({ face: 'edge ' + face, x: xe, y, d: 8, depth: 25, use: 'dowel' }));
          ej.cams.forEach(y => {
            holes.push({ face: 'edge ' + face, x: xe, y, d: 8, depth: CAM_X, use: 'Minifix bolt passage' });
            holes.push({ face: inner, x: xe ? r1(h - CAM_X) : CAM_X, y, d: 15, depth: 13.5, use: 'Minifix cam' });
          });
        });
        cams += ejB.cams.length + ejT.cams.length; dowels += ejB.dowels.length + ejT.dowels.length;
      } else {
        ends.forEach(([xe, face, , dd]) => dd.forEach(y => holes.push({ face: 'edge ' + face, x: xe, y, d: 8, depth: 25, use: 'dowel' })));
        dowels += ddB.length + ddT.length;
      }
      const p = add({ id: nextId('V'), name: kind === 'end' ? (vx === 0 ? 'End left' : 'End right') : 'Divider', kind,
        L: r1(h), Wd: Dc, T: t, group: 'carcass',
        edges: banded ? ['L1 (front)'] : [],
        holes, row: row.r, x: vx });
      verticalAt[row.r + ':' + vx] = p;
    }));

    // Doors: one leaf hinged left, or a pair in wide bays
    const HW = MJERA.hardware;
    const hs = HW.spec('hinge'), os = HW.spec('opener'), rs = HW.spec('runner'), sc = HW.spec('screws'), pilot = HW.spec('pilot');
    const chk = sp => sp && sp.verify ? ', check spec' : '';
    // Pilot holes for a fitting: pts = [[along L, across W]] offsets from (x, y)
    const pilots = (part, face, x, y, pts, use) => pts.forEach(([dx, dy]) =>
      part.holes.push({ face, x: r1(x + dx), y: r1(y + dy), d: pilot.d, depth: pilot.depth, use }));
    // Same, but slide the fitting along the part (16 mm steps) until no pilot meets an existing hole,
    // on the same face or drilled from the other face.
    const meets = (part, h) => part.holes.some(e => typeof e.x === 'number' && typeof e.d === 'number' && !String(e.face).startsWith('edge') &&
      Math.hypot(e.x - h.x, e.y - h.y) < (e.d + h.d) / 2 + 1 &&
      (e.face === h.face || typeof e.depth !== 'number' || e.depth + h.depth > part.T - 2));
    const placePilots = (part, face, x, y, pts, use) => {
      for (const s of [0, -16, 16, -32, 32, -48, 48, -64, 64]) {
        const hs2 = pts.map(([dx, dy]) => ({ face, x: r1(x + s + dx), y: r1(y + dy), d: pilot.d, depth: pilot.depth, use }));
        if (hs2.every(h => h.x - h.d / 2 > 0 && h.x + h.d / 2 < part.L && !meets(part, h))) { part.holes.push(...hs2); return; }
      }
      pilots(part, face, x, y, pts, use + ' — clashes, place by hand');
    };
    const openerJobs = [];   // drilled last, once every other hole is known
    // The two walls of a bay
    const bayWalls = (row, c) => ({
      left: verticalAt[row.r + ':' + (c.j === 0 ? 0 : row.dividers[c.j - 1])],
      right: verticalAt[row.r + ':' + (c.j === row.cells.length - 1 ? W - t : row.dividers[c.j])]
    });
    const wallFace = (wall, side) => (side === 'left' ? 'right face' : 'left face') + (wall.kind === 'end' ? ' (inside)' : '');
    let hinges = 0, openers = 0, openersLong = 0, screws4 = 0;
    const g = C.build.doorGap;
    const hingeXs = L => {
      const n = HW.hingesFor(L);
      const inset = L < 400 ? Math.max(50, L / 4) : 100;
      return Array.from({ length: n }, (_, i) => r1(inset + (L - 2 * inset) * i / (n - 1)));
    };
    rows.forEach(row => row.cells.forEach(c => {
      if (c.front !== 'door') return;
      const L = r1(c.h - 2 * g);
      const Wd = c.pair ? r1((c.w - 3 * g) / 2) : r1(c.w - 2 * g);
      const walls = bayWalls(row, c);
      (c.pair ? ['left', 'right'] : ['left']).forEach(side => {
        const xs = hingeXs(L).map(x => side === 'right' ? x + hs.pairOffset : x);
        hinges += xs.length;
        if (os.longOver && L > os.longOver && HW.item('openerLong')) openersLong++; else openers++;
        const door = add({ id: nextId('D'), name: c.pair ? (side === 'left' ? 'Door left' : 'Door right') : 'Door', kind: 'door', L, Wd, T: t, group: 'carcass',
          edges: banded ? ['L1', 'L2', 'W1', 'W2'] : [],
          holes: xs.map(x => ({ face: 'inside', x, y: hs.cupY, d: hs.cupD, depth: hs.cupDepth, use: 'hinge cup (y from hinge edge)' })), cell: c.key, row: row.r, side });
        if (hs.cupScrews) xs.forEach(x => pilots(door, 'inside', x, hs.cupY, hs.cupScrews, 'hinge cup screw (pilot)'));
        const wall = walls[side];
        const face = wallFace(wall, side);
        xs.forEach(xh => hs.plateHoles.forEach(([dx, dy]) => wall.holes.push({ face, x: r1(g + xh + dx), y: hs.plateLine + t + dy, d: hs.plateD, depth: hs.plateDepth, use: 'hinge plate' })));
        // Push-to-open: single door on the wall opposite the hinges; pairs under the shelf above, near the meeting edges.
        if (os.holes) {
          const use = (os.kind === 'tipon' ? 'push-to-open adapter (pilot' : 'push latch (pilot') + chk(os) + ')';
          if (c.pair) {
            const cx = (c.x0 + c.x1) / 2 + (side === 'left' ? -60 : 60);
            openerJobs.push([horizAt[row.r + 1], 'underside', cx, os.setback + t, os.holes, use]);
          } else {
            openerJobs.push([walls.right, wallFace(walls.right, 'right'), g + L - os.fromTop, os.setback + t, os.holes, use]);
          }
        }
      });
    }));

    // Drawers: inset front + glued box, on side-mounted or undermount runners (js/hardware.js)
    let drawers = 0, frontScrews = 0, backScrews = 0;
    const dr = C.build.drawer;
    const under = rs.mount === 'under';
    rows.forEach(row => row.cells.forEach(c => {
      if (c.front !== 'drawer') return;
      drawers++;
      const fL = r1(c.w - 2 * g), fW = r1(c.h - 2 * g);
      const boxH = Math.max(60, Math.min(dr.boxMax, Math.round(c.h - 60)));
      const inL = r1(under ? c.w - rs.innerDeduct : c.w - 2 * rs.sideGap - 2 * t);   // between the sides
      const boxW = r1(inL + 2 * t);
      const sideL = under ? design.runner - rs.lengthDeduct : design.runner;
      const boxBase = rs.lift + (under ? 0 : backT);   // lower edge of the box front above the bay floor
      const meta = { cell: c.key, row: row.r };

      // Runner screw holes on both bay walls: front, middle and rear on the 32 mm grid
      if (rs.wallHoles) {
        const nl = design.runner, wh = rs.wallHoles;
        const grid = [0, 32 * Math.round((nl - 74) / 64), 32 * Math.floor((nl - 74) / 32)].filter((v, i, a) => a.indexOf(v) === i);
        const walls = bayWalls(row, c);
        const use = 'runner screw (pilot' + chk(wh) + ')';
        ['left', 'right'].forEach(side => pilots(walls[side], wallFace(walls[side], side), wh.height, t + wh.front + 37, grid.map(v => [0, v]), use));
      }

      // Undermount: bottom sits in a groove, the back stands on the bottom.
      const gr = under ? { y: rs.bottomRecess, w: r1(backT + rs.groove.extra), depth: rs.groove.depth } : null;
      const backY0 = under ? r1(gr.y + backT) : 0;            // lower edge of the box back, from the side's lower edge
      const backH = r1(boxH - backY0);
      const ysFront = under ? [Math.max(Math.round(boxH * 0.25), gr.y + gr.w + 12), Math.round(boxH * 0.75)] : [Math.round(boxH * 0.25), Math.round(boxH * 0.75)];
      const ysBack = under ? [Math.round(backH * 0.25), Math.round(backH * 0.75)] : ysFront;
      const sx = [r1(inL * 0.15), r1(inL * 0.85)];
      const groove = len => ({ op: 'groove', face: 'inside', x0: 0, x1: len, y: gr.y, w: gr.w, depth: gr.depth, use: 'groove for drawer bottom (y = lower edge)' });

      add({ id: nextId('F'), name: 'Drawer front', kind: 'drawerFront', L: fL, Wd: fW, T: t, group: 'carcass',
        edges: banded ? ['L1', 'L2', 'W1', 'W2'] : [],
        holes: sx.flatMap(x => ysFront.map(y => ({ face: 'inside', x: r1((fL - inL) / 2 + x), y: r1(boxBase - g + y), d: 3, depth: 10, use: 'pilot (drawer-front screw)' }))), ...meta });
      for (let k = 0; k < 2; k++) add({ id: nextId('S'), name: 'Drawer side', kind: 'drawerSide', L: r1(sideL), Wd: boxH, T: t, group: 'carcass',
        edges: banded ? ['L1'] : [],
        holes: ysFront.map(y => ({ face: 'inside', x: t / 2, y, d: 8, depth: 12, use: 'dowel (glue)' }))
          .concat(ysBack.map(y => ({ face: 'inside', x: r1(sideL - t / 2), y: r1(backY0 + y), d: 8, depth: 12, use: 'dowel (glue)' })))
          .concat(under ? [groove(r1(sideL))] : []), ...meta });
      const endDowels = ys => [[0, 'end 0'], [inL, 'end 1']].flatMap(([xe, f]) => ys.map(y => ({ face: 'edge ' + f, x: xe, y, d: 8, depth: 25, use: 'dowel (glue)' })));
      add({ id: nextId('S'), name: 'Drawer box front', kind: 'drawerEnd', L: inL, Wd: boxH, T: t, group: 'carcass',
        edges: banded ? ['L1'] : [],
        holes: endDowels(ysFront)
          .concat(sx.flatMap(x => ysFront.map(y => ({ face: 'front', x, y, d: 4.5, depth: 'through', use: 'drawer-front screw' }))))
          .concat(under ? [groove(inL)] : []), ...meta });
      add({ id: nextId('S'), name: 'Drawer box back', kind: 'drawerEnd', L: inL, Wd: backH, T: t, group: 'carcass',
        edges: banded ? ['L1'] : [], holes: endDowels(ysBack), ...meta });

      let bL, bW, bottomHoles;
      if (under) {
        // Fits the side and front grooves (1 mm play each), runs under the back to the rear of the box.
        bL = r1(inL + 2 * (gr.depth - 1));
        bW = r1(sideL - t + gr.depth - 1);
        bottomHoles = along(40, bL - 40, 250).map(x => [x, bW - t / 2]);   // screwed up into the back
      } else {
        bL = boxW; bW = sideL;
        bottomHoles = [t / 2, sideL - t / 2].flatMap(y => along(40, boxW - 40, 250).map(x => [x, y]))
          .concat([t / 2, boxW - t / 2].flatMap(x => along(40, sideL - 40, 250).slice(1, -1).map(y => [x, y])));
      }
      add({ id: nextId('S'), name: 'Drawer bottom', kind: 'drawerBottom', L: bL, Wd: bW, T: backT, group: 'back', edges: [],
        holes: bottomHoles.map(([x, y]) => ({ face: 'underside', x: r1(x), y: r1(y), d: 4, depth: 'through + countersink', use: 'back screw' })), ...meta });
      dowels += 8; frontScrews += 4; backScrews += bottomHoles.length;
      screws4 += sc.runnerPerSide * 2 * (under ? 1 : 2) + (under && HW.item('lock') ? 4 : 0);
    }));

    // Wardrobe rails: a support on both walls of every bay in the hanging row
    const rails = rows.filter(r => r.hang).reduce((n, r) => n + r.cells.length, 0);
    const rsup = HW.spec('railSupport');
    rows.filter(r => r.hang).forEach(row => row.cells.forEach(c => {
      const walls = bayWalls(row, c);
      ['left', 'right'].forEach(side => pilots(walls[side], wallFace(walls[side], side), row.h - rsup.below, Dc / 2, rsup.holes, 'rail support (pilot' + chk(rsup) + ')'));
    }));

    openerJobs.forEach(j => placePilots(...j));

    // Back: full overlay (split on shelf lines), or an end brace on each side of every row
    const backPanel = (name, kind, x0, x1, y0, y1, first, last) => {
      const off0 = first ? 0 : 0.5, off1 = last ? 0 : 0.5;
      const holes = [];
      const screw = (x, y) => holes.push({ face: 'rear', x: r1(x - x0), y: r1(Math.min(y1 - 5, Math.max(y0 + 5, y)) - y0 - off0), d: 4, depth: 'through + countersink', use: 'back screw' });
      for (let i = 0; i <= R; i++) { const y = hcY(i); if (y >= y0 - 0.1 && y <= y1 + 0.1) along(x0 + 40, x1 - 40, 250).forEach(x => screw(x, y)); }
      rows.forEach(row => {
        if (row.y0 < y0 - 0.1 || row.y1 > y1 + 0.1) return;
        const ys = row.h > 300 ? [row.y0 + row.h / 3, row.y0 + 2 * row.h / 3] : [row.y0 + row.h / 2];
        rowVerticals(row).forEach(([vx]) => { const cx = vx + t / 2; if (cx > x0 && cx < x1) ys.forEach(y => screw(cx, y)); });
      });
      backScrews += holes.length;
      return add({ id: nextId('B'), name, kind, L: r1(x1 - x0), Wd: r1(y1 - y0 - off0 - off1), T: backT, group: 'back', edges: [], holes, x0, y0 });
    };
    if (design.hasBack) {
      const limit = material.back.sheet[1] - 2 * C.build.trim;
      const cuts = [0];
      let start = 0;
      while (Hb - start > limit) {
        let best = null;
        for (let i = 1; i < R; i++) { const y = hcY(i); if (y > start && y - start <= limit) best = y; }
        if (best === null) break;
        cuts.push(best); start = best;
      }
      cuts.push(Hb);
      for (let k = 0; k < cuts.length - 1; k++) backPanel('Back panel', 'back', 0, W, cuts[k], cuts[k + 1], k === 0, k === cuts.length - 2);
    } else {
      rows.forEach(row => {
        const y0 = row.r === 0 ? 0 : hcY(row.r), y1 = row.r === R - 1 ? Hb : hcY(row.r + 1);
        const wl = Math.min(300, row.cells[0].w + t), wr = Math.min(300, row.cells[row.cells.length - 1].w + t);
        backPanel('End brace', 'brace', 0, wl, y0, y1, row.r === 0, row.r === R - 1).row = row.r;
        backPanel('End brace', 'brace', W - wr, W, y0, y1, row.r === 0, row.r === R - 1).row = row.r;
      });
    }

    // Base
    let legs = 0, brackets = 0;
    if (design.baseKind === 'plinth') {
      const railL = W - 80;
      const ret = D - 2 * t - 40 - backT;
      const retX = [t / 2, railL - t / 2].concat(W > 1200 ? [railL / 2] : []);
      const railHoles = retX.flatMap(x => [20, base - 20].map(y => ({ face: 'inner', x: r1(x), y, d: 8, depth: 12, use: 'dowel (glue)' })));
      add({ id: nextId('P'), name: 'Plinth front', kind: 'plinth', L: railL, Wd: base, T: t, group: 'carcass', edges: banded ? ['L1'] : [], holes: railHoles });
      add({ id: nextId('P'), name: 'Plinth back', kind: 'plinth', L: railL, Wd: base, T: t, group: 'carcass', edges: [], holes: railHoles.map(x => ({ ...x })) });
      retX.forEach(() => add({ id: nextId('P'), name: 'Plinth return', kind: 'plinth', L: ret, Wd: base, T: t, group: 'carcass', edges: [],
        holes: [[0, 'end 0'], [ret, 'end 1']].flatMap(([xe, f]) => [20, base - 20].map(y => ({ face: 'edge ' + f, x: xe, y, d: 8, depth: 25, use: 'dowel (glue)' }))) }));
      dowels += retX.length * 4;
      brackets = retX.length * 2;
    } else if (design.baseKind === 'legs') {
      legs = W > 1200 ? 6 : 4;
    }
    screws4 += (openers + openersLong) * sc.opener + rails * 2 * sc.railSupport + legs * sc.leg;
    const wallHung = !!design.product.wall;
    const wallBrackets = wallHung || H <= C.build.wallFixOver ? 0 : W > 1600 ? 3 : 2;
    const hangers = wallHung ? (W > 1600 ? 3 : 2) : 0;

    const line = HW.line;
    const tipon = os.kind === 'tipon';
    const hardware = [
      line('cam', cams),
      line('dowel', dowels),
      line('backScrew', backScrews),
      line('hinge', hinges),
      line('plate', hinges),
      line('plateScrew', hinges * hs.plateHoles.length),
      line('cupScrew', hinges * sc.cup),
      line('opener', openers),
      line('openerLong', openersLong),
      tipon ? line('adapter', openers) : null,
      tipon ? line('adapterLong', openersLong) : null,
      line('runner', drawers, { l: design.runner }, design.runner),
      under ? line('lock', drawers) : null,
      line('frontScrew', frontScrews),
      line('rail', rails),
      line('leg', legs, { h: C.build.legHeight }),
      line('bracket', brackets),
      line('wallFix', wallBrackets),
      line('hanger', hangers),
      line('screw4x16', screws4)
    ].filter(x => x && x.qty > 0);

    const edgeMeters = parts.reduce((m, p) => m + p.edges.reduce((s, e) => s + (e[0] === 'L' ? p.L : p.Wd), 0), 0) / 1000;
    const holes = parts.reduce((n, p) => n + p.holes.length, 0);
    const cutMeters = parts.reduce((m, p) => m + p.L + p.Wd, 0) / 1000;
    const areaM2 = parts.filter(p => p.group === 'carcass').reduce((a, p) => a + p.L * p.Wd, 0) / 1e6;
    const preinstalled = cams * 2 + dowels / 2 + hinges * 2 + openers + openersLong;   // fittings we fit before shipping (hinges + plates)

    const grain = !!(material.grain || color.grain);
    return { parts, hardware, edgeMeters, holes, cutMeters, areaM2, grain, preinstalled, wallBrackets, hangers, drawers, rails, PKG_NAMES,
      hw: { brand: HW.brand().name, opener: os.kind, runner: rs.mount } };
  }

  function grouped(cut) {
    const map = new Map();
    cut.parts.forEach(p => {
      const k = [p.group, p.name, p.L, p.Wd, p.T].join('|');
      if (!map.has(k)) map.set(k, { name: p.name, kind: p.kind, group: p.group, L: p.L, Wd: p.Wd, T: p.T, edges: p.edges, pkg: p.pkg, ids: [], qty: 0 });
      const g = map.get(k); g.ids.push(p.id); g.qty++;
    });
    return [...map.values()];
  }

  MJERA.cutlist = { build, grouped, PKG_NAMES };
})();
