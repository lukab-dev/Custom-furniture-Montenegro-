/*
 * Real-time 3D view of a design (three.js, WebGL 2).
 *
 * Every board of the design becomes a box with the right material: wood grain that follows the
 * board's long axis, layered edges on plywood, lacquer sheen on MDF. Lighting is a neutral studio
 * environment plus one soft shadow-casting key light; the floor and wall only catch shadows, so
 * the page background shows through.
 *
 * MJERA.view3d.create(container, opts) -> viewer
 *   opts: { interactive, sway, onPick(key) }
 *   viewer.update(design, { assemble })   rebuild for a design; assemble = parts drop into place
 *   viewer.setOpen(bool)                  swing doors / slide drawers
 *   viewer.set({ person, dims })          scale figure and dimension lines
 * MJERA.view3d.thumbnail(design, w, h) -> PNG data URL (transparent background)
 *
 * This file is an ES module. If it or WebGL fails to load, MJERA.view3d stays undefined and the
 * site falls back to the SVG drawings in preview.js.
 */
import * as T from '../vendor/three.bundle.min.js';

const MM = 0.001;
const FOV = 26;
const ACCENT = 0xff5a1f;

function supported() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; }
}

// ---------- textures (shared) ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let grainTex, plyTex;
function textures() {
  if (grainTex) return;
  // Wood grain: fine streaks along V, a few wider bands. Multiplied over the board colour.
  let c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  let g = c.getContext('2d'); const r = rng(11);
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(90,60,30,${0.015 + r() * 0.03})`; g.fillRect(r() * c.width, 0, 20 + r() * 70, c.height); }
  for (let i = 0; i < 260; i++) {
    const x = r() * c.width, w = 0.5 + r() * 1.2, drift = (r() - 0.5) * 26;
    g.strokeStyle = `rgba(70,45,20,${0.02 + r() * 0.07})`; g.lineWidth = w;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + drift, c.height * 0.33, x - drift, c.height * 0.66, x, c.height); g.stroke();
  }
  grainTex = new T.CanvasTexture(c); grainTex.wrapS = grainTex.wrapT = T.RepeatWrapping; grainTex.colorSpace = T.SRGBColorSpace; grainTex.anisotropy = 8;
  // Plywood edge: 13 veneer layers across V.
  c = document.createElement('canvas'); c.width = 64; c.height = 208;
  g = c.getContext('2d'); const r2 = rng(5);
  for (let i = 0; i < 13; i++) {
    g.fillStyle = i % 2 ? '#b08a5a' : '#e4cba2'; g.fillRect(0, i * 16, 64, 16);
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(80,55,25,${r2() * 0.12})`; g.fillRect(r2() * 64, i * 16, 1 + r2() * 5, 16); }
  }
  plyTex = new T.CanvasTexture(c); plyTex.wrapS = T.RepeatWrapping; plyTex.colorSpace = T.SRGBColorSpace; plyTex.anisotropy = 8;
}

const MIRROR = 1002;   // THREE.MirroredRepeatWrapping
const images = new Map(), loaded = new Map();
function loadImage(src) {
  if (!images.has(src)) images.set(src, new Promise((ok, no) => { const im = new Image(); im.onload = () => { loaded.set(src, im); ok(im); }; im.onerror = no; im.src = src; }));
  return images.get(src);
}
/** Resolves when the decor images of these colours are in memory (so stills can be rendered with them). */
function preload(colors) {
  return Promise.all(colors.filter(c => c && c.image).map(c => loadImage(c.image).catch(() => null))).then(() => new Promise(r => setTimeout(r, 0)));
}

const matCache = new Map();
function materialsFor(design) {
  const key = design.material.id + ':' + design.color.id;
  if (matCache.has(key)) return matCache.get(key);
  textures();
  const id = design.material.id, hex = design.color.hex;
  const grain = !!(design.material.grain || design.color.grain);
  const laminate = id === 'ply' && design.color.id !== 'natural';
  // Melamine surface textures differ in sheen: SU super matt … BS office structure
  const finish = { SU: 0.92, PD: 0.84, PE: 0.78, BS: 0.72 }[(design.color.code || '').split(' ')[1]];
  let surface, tile = [0.5, 1.6];
  if (design.color.image) {
    // the maker's decor image; the flat colour shows until it has loaded. Mirrored repeat hides the seam on long boards.
    surface = new T.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0 });
    tile = design.material.imageSpan || [1.2, 1.8];
    const apply = tex => {
      tex.wrapS = tex.wrapT = MIRROR; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
      surface.map = tex; surface.color.set(0xffffff); surface.needsUpdate = true;
    };
    const ready = loaded.get(design.color.image);
    if (ready) apply(new T.CanvasTexture(ready));      // already in memory: usable in this very frame (stills need that)
    else loadImage(design.color.image).then(img => new T.CanvasTexture(img), () => new T.CanvasTexture(MJERA.decor.canvas(design.color, 640, 1280)))
      .then(tex => { apply(tex); window.dispatchEvent(new Event('mjera:texture')); }).catch(() => {});
  } else if (design.color.wood && window.MJERA && MJERA.decor) {
    // a decor drawn from its recipe: the texture carries the colour
    const tex = new T.CanvasTexture(MJERA.decor.canvas(design.color, 640, 1280));
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
    surface = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, map: tex });
    tile = MJERA.decor.TILE;
  } else surface = new T.MeshStandardMaterial({ color: hex, roughness: finish || (id === 'mdf' ? 0.42 : id === 'ply' ? 0.62 : 0.72), metalness: 0, map: grain && !laminate ? grainTex : null });
  const edge = id === 'ply' ? new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, map: plyTex }) : surface;
  const m = { surface, edge, tile };
  matCache.set(key, m);
  return m;
}
const steel = new T.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.45, metalness: 0.7 });
const chrome = new T.MeshStandardMaterial({ color: 0xd8d8dc, roughness: 0.22, metalness: 1 });

// ---------- geometry ----------
const AX = ['x', 'y', 'z'];
const FACES = [['x', 'z', 'y'], ['x', 'z', 'y'], ['y', 'x', 'z'], ['y', 'x', 'z'], ['z', 'x', 'y'], ['z', 'x', 'y']];   // [normal, u, v] per box face
let partSeed = 0;

/** A board. Sizes and min corner in mm. thick = axis of the thickness, grain = axis the grain runs along. */
function board(x, y, z, w, h, d, thick, grain, mats) {
  const dim = { x: w * MM, y: h * MM, z: d * MM };
  const geo = new T.BoxGeometry(dim.x, dim.y, dim.z);
  const uv = geo.attributes.uv;
  // Each board takes its own patch of the decor. Where the board is smaller than the image the patch stays
  // inside it, so no repeat seam (or mirror line) crosses the board.
  const [tu, tv] = mats.tile, r1 = (++partSeed * 0.6180339) % 1, r2 = (partSeed * 0.7548777) % 1;
  const across = AX.find(a => a !== thick && a !== grain), su = dim[across] / tu, sv = dim[grain] / tv;
  const off = su < 1 ? r1 * (1 - su) : r1, offV = sv < 1 ? r2 * (1 - sv) : r2;
  const faceMats = [];
  FACES.forEach(([n, ua, va], f) => {
    const big = n === thick;
    faceMats.push(big ? mats.surface : mats.edge);
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k; const u = uv.getX(i), v = uv.getY(i);
      if (big) {
        if (ua === grain) uv.setXY(i, v * dim[va] / tu + off, u * dim[ua] / tv + offV);
        else uv.setXY(i, u * dim[ua] / tu + off, v * dim[va] / tv + offV);
      } else if (mats.edge === mats.surface) {       // edge banded in the same decor: grain runs along the edge
        if (ua === thick) uv.setXY(i, u * dim[ua] / tu + off, v * dim[va] / tv + offV);
        else uv.setXY(i, v * dim[va] / tu + off, u * dim[ua] / tv + offV);
      } else if (ua === thick) uv.setXY(i, v * dim[va] / 0.5 + off, u);
      else uv.setXY(i, u * dim[ua] / 0.5 + off, v);
    }
  });
  const mesh = new T.Mesh(geo, faceMats);
  mesh.position.set((x + w / 2) * MM, (y + h / 2) * MM, (z + d / 2) * MM);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Builds the unit. Local coords in metres: x 0..W, y from the floor, z 0 (wall) .. D (front). */
function buildUnit(design) {
  const { W, D, t, backT, base, lift, levels, rows, R, Hb } = design;
  const mats = materialsFor(design);
  const root = new T.Group();
  const parts = [];        // in assembly order
  const movers = [];       // doors and drawers
  const hits = [];
  const add = o => { root.add(o); parts.push(o); return o; };
  const y0 = base + lift;  // underside of the bottom board
  const g = 2;

  // base
  if (design.baseKind === 'plinth') {
    const p = new T.Group();
    p.add(board(40, lift, D - 40 - t, W - 80, base, t, 'z', 'x', mats));
    p.add(board(40, lift, backT + 20, W - 80, base, t, 'z', 'x', mats));
    [40, W - 40 - t].forEach(x => p.add(board(x, lift, backT + 20 + t, t, base, D - 60 - backT - 2 * t, 'x', 'z', mats)));
    add(p);
  } else if (design.baseKind === 'legs') {
    const p = new T.Group();
    const xs = W > 1200 ? [75, W / 2, W - 75] : [75, W - 75];
    xs.forEach(x => [70, D - 70].forEach(z => {
      const leg = new T.Mesh(new T.CylinderGeometry(13 * MM, 10 * MM, base * MM, 20), steel);
      leg.position.set(x * MM, (lift + base / 2) * MM, z * MM); leg.castShadow = true; p.add(leg);
    }));
    add(p);
  }

  const verticals = row => [0, ...row.dividers, W - t];
  add(board(0, y0 + levels[0], backT, W, t, D - backT, 'y', 'x', mats));
  rows.forEach((row, r) => {
    const v = new T.Group();
    verticals(row).forEach(x => v.add(board(x, y0 + row.y0, backT, t, row.h, D - backT, 'x', 'y', mats)));
    add(v);
    add(board(0, y0 + levels[r + 1], backT, W, t, D - backT, 'y', 'x', mats));
  });
  if (design.hasBack) add(board(0, y0, 0, W, Hb, backT, 'z', 'y', mats));   // shown upright; the back is a plain thin board in most materials

  rows.forEach(row => row.cells.forEach(c => {
    const cy = y0 + c.y0, cw = c.w, ch = c.h;
    if (c.rail) {
      const rail = new T.Mesh(new T.CylinderGeometry(12 * MM, 12 * MM, cw * MM, 20), chrome);
      rail.rotation.z = Math.PI / 2; rail.position.set((c.x0 + cw / 2) * MM, (cy + ch - 70) * MM, (backT + (D - backT) / 2) * MM);
      rail.castShadow = true; add(rail);
    }
    if (c.front === 'door') {
      const lw = c.pair ? (cw - 3 * g) / 2 : cw - 2 * g;
      (c.pair ? ['left', 'right'] : ['left']).forEach(side => {
        const pivot = new T.Group();
        pivot.position.set((side === 'left' ? c.x0 + g : c.x1 - g) * MM, 0, D * MM);
        pivot.add(board(side === 'left' ? 0 : -lw, cy + g, -t, lw, ch - 2 * g, t, 'z', 'y', mats));
        add(pivot); movers.push({ o: pivot, door: side === 'left' ? -1 : 1 });
      });
    } else if (c.front === 'drawer') {
      const dg = new T.Group();
      const boxH = Math.max(60, Math.min(200, Math.round(ch - 60))), boxD = design.runner, bx = c.x0 + 13, bw = cw - 26, by = cy + 15 + backT, bz = D - t - boxD;
      dg.add(board(c.x0 + g, cy + g, D - t, cw - 2 * g, ch - 2 * g, t, 'z', 'y', mats));   // grain upright, like the doors
      dg.add(board(bx, by, bz, t, boxH, boxD, 'x', 'z', mats));
      dg.add(board(bx + bw - t, by, bz, t, boxH, boxD, 'x', 'z', mats));
      dg.add(board(bx + t, by, bz, bw - 2 * t, boxH, t, 'z', 'x', mats));
      dg.add(board(bx, by - backT, bz, bw, backT, boxD, 'y', 'x', mats));
      add(dg); movers.push({ o: dg, travel: boxD * 0.78 * MM });
    }
    // click / hover target on the front plane of the bay
    const hit = new T.Mesh(new T.PlaneGeometry(cw * MM, ch * MM), new T.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, depthWrite: false }));
    hit.position.set((c.x0 + cw / 2) * MM, (cy + ch / 2) * MM, (D + 1.5) * MM);
    hit.userData.key = c.key; hit.renderOrder = 2;
    root.add(hit); hits.push(hit);
  }));

  root.position.set(-W / 2 * MM, 0, -D / 2 * MM);
  parts.forEach(p => { p.userData.rest = p.position.clone(); });
  return { root, parts, movers, hits };
}

// Scale figure: a flat 1.75 m silhouette that always turns to face the camera
function silhouette() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 768;
  const g = c.getContext('2d'), k = c.height / 1800, cx = c.width / 2;
  const half = [[45, 1505], [180, 1440], [228, 1370], [252, 1010], [222, 815], [190, 815], [192, 1000], [168, 1270],
    [158, 960], [140, 520], [128, 70], [150, 0], [40, 0], [44, 70], [24, 860], [0, 885]];
  const pts = half.concat(half.slice().reverse().map(([x, y]) => [-x, y]));
  g.fillStyle = 'rgba(160,160,156,.55)';
  g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * k, c.height - y * k)); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(cx, c.height - 1638 * k, 92 * k, 112 * k, 0, 0, Math.PI * 2); g.fill();
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(0.6, 1.8), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.y = 0.9;
  const grp = new T.Group(); grp.add(m);
  return grp;
}

function dispose(obj) {
  obj.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.userData.key && o.material) o.material.dispose(); });
}
const ease = p => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

// ---------- viewer ----------
function create(container, opts = {}) {
  if (!supported()) return null;
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'view3d-canvas';
  container.appendChild(canvas);
  const labels = document.createElement('div'); labels.className = 'view3d-labels'; container.appendChild(labels);

  const scene = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  const key = new T.DirectionalLight(0xffffff, 1.25);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.015;
  scene.add(key, key.target);
  const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wall = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.07 }));
  wall.receiveShadow = true; scene.add(wall);

  const camera = new T.PerspectiveCamera(FOV, 1, 0.05, 80);
  const controls = new T.OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false; controls.enableZoom = false;
  controls.minPolarAngle = 0.95; controls.maxPolarAngle = 1.56; controls.minAzimuthAngle = -1.25; controls.maxAzimuthAngle = 1.25;
  controls.rotateSpeed = 0.7;
  canvas.style.touchAction = 'pan-y';     // vertical swipes still scroll the page

  const person = silhouette(); person.visible = false; scene.add(person);
  const dimLines = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0x71717a }));
  dimLines.visible = false; scene.add(dimLines);
  const dimLabels = ['w', 'h', 'd'].map(() => { const el = document.createElement('span'); labels.appendChild(el); return { el, at: new T.Vector3() }; });

  const state = { unit: null, design: null, open: 0, openGoal: 0, person: false, dims: false, assembleT: -1, dist: 4, goalDist: 4, goal: new T.Vector3(), first: true, dragging: false, hover: null, visible: true, t0: performance.now(), dirty: true };
  const ray = new T.Raycaster(), ptr = new T.Vector2();

  function frameCamera(snap) {
    const d = state.design; if (!d) return;
    const W = d.W * MM, D = d.D * MM, top = (d.H + d.lift) * MM;
    const aspect = camera.aspect, tan = Math.tan(T.MathUtils.degToRad(FOV / 2));
    const left = state.person ? 0.95 : 0;
    const ww = W + D * 0.9 + left + (state.dims ? 0.35 : 0.12), hh = Math.max(top, state.person ? 1.8 : 0) + D * 0.35 + (state.dims ? 0.3 : 0.14);
    state.goalDist = Math.max(hh / 2 / tan, ww / 2 / (tan * aspect)) * 1.08 + D / 2;
    state.goal.set(-left / 2 + (state.dims ? 0.08 : 0), Math.max(top, state.person ? 1.75 : 0) * 0.47, 0);
    if (snap || state.first) {
      state.first = false; state.dist = state.goalDist; controls.target.copy(state.goal);
      const az = opts.azimuth != null ? opts.azimuth : 0.5, pol = 1.36;
      camera.position.set(state.goal.x + state.dist * Math.sin(pol) * Math.sin(az), state.goal.y + state.dist * Math.cos(pol), state.goal.z + state.dist * Math.sin(pol) * Math.cos(az));
      controls.update();
    }
    const s = Math.max(W, top, 1) * 1.1;
    key.target.position.set(0, top / 2, 0);
    key.position.set(-s * 0.9, top / 2 + s * 1.7, s * 1.6);
    const sc = key.shadow.camera; sc.left = -s * 1.4; sc.right = s * 1.4; sc.top = s * 1.4; sc.bottom = -s * 1.4; sc.near = 0.1; sc.far = s * 6; sc.updateProjectionMatrix();
    wall.position.set(0, 0, -D / 2 - 0.002);
    person.position.set(-W / 2 - 0.45, 0, D / 2 - 0.1);
    // dimension lines: width above the front, height at the right front, depth along the floor at the right
    const o = 0.12, x1 = W / 2, z1 = D / 2, y0 = d.lift * MM, e = 0.035;
    const seg = [
      -x1, top + o, z1, x1, top + o, z1, -x1, top + o - e, z1, -x1, top + o + e, z1, x1, top + o - e, z1, x1, top + o + e, z1,
      x1 + o, y0, z1, x1 + o, top, z1, x1 + o - e, y0, z1, x1 + o + e, y0, z1, x1 + o - e, top, z1, x1 + o + e, top, z1,
      x1 + o, y0, -z1, x1 + o, y0, z1, x1 + o - e, y0, -z1, x1 + o + e, y0, -z1
    ];
    dimLines.geometry.setAttribute('position', new T.Float32BufferAttribute(seg, 3));
    dimLabels[0].at.set(0, top + o + 0.06, z1); dimLabels[0].el.textContent = d.W / 10 + ' cm';
    dimLabels[1].at.set(x1 + o + 0.09, (y0 + top) / 2, z1); dimLabels[1].el.textContent = d.H / 10 + ' cm';
    dimLabels[2].at.set(x1 + o + 0.09, y0, 0); dimLabels[2].el.textContent = d.D / 10 + ' cm';
  }

  function applyMovers() {
    if (!state.unit) return;
    const n = state.unit.movers.length;
    state.unit.movers.forEach((m, i) => {
      const p = ease(state.open * (1 + 0.5) - (n > 1 ? i / (n - 1) : 0) * 0.5);
      if (m.door) m.o.rotation.y = m.door * p * 1.65;
      else m.o.position.z = m.o.userData.rest.z + p * m.travel;
    });
  }

  function update(design, o = {}) {
    if (state.unit) { scene.remove(state.unit.root); dispose(state.unit.root); }
    state.design = design;
    state.unit = buildUnit(design);
    scene.add(state.unit.root);
    state.hover = null;
    if (o.assemble && !reduced()) state.assembleT = 0; else state.assembleT = -1;
    frameCamera(o.snap);
    applyMovers();
    state.dirty = true;
  }

  function reduced() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    frameCamera(); state.dirty = true;
  }

  let last = performance.now();
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!state.visible || !state.unit) return;
    const real = Math.min(1, (now - last) / 1000), dt = Math.min(0.05, real); last = now;   // animations keep real time on slow devices
    let moving = state.dirty; state.dirty = false;

    // doors / drawers
    if (Math.abs(state.openGoal - state.open) > 0.001) { state.open += (state.openGoal - state.open) * Math.min(1, real * 4.2); moving = true; applyMovers(); }
    else if (state.open !== state.openGoal) { state.open = state.openGoal; applyMovers(); moving = true; }

    // parts drop into place
    if (state.assembleT >= 0) {
      state.assembleT += real; moving = true;
      const parts = state.unit.parts, step = Math.min(0.06, 0.7 / parts.length);
      let done = true;
      parts.forEach((p, i) => {
        const q = (state.assembleT - i * step) / 0.55, k = ease(q);
        p.visible = q > 0; p.position.y = p.userData.rest.y + (1 - k) * 0.28;
        if (q < 1) done = false;
      });
      if (done) state.assembleT = -1;
    }

    // camera: follow size changes, sway when asked
    const off = camera.position.clone().sub(controls.target);
    if (Math.abs(state.goalDist - state.dist) > 0.0005 || controls.target.distanceToSquared(state.goal) > 1e-7) {
      state.dist += (state.goalDist - state.dist) * Math.min(1, dt * 7);
      controls.target.lerp(state.goal, Math.min(1, dt * 7)); moving = true;
    }
    off.setLength(state.dist);
    if (opts.sway && !state.dragging && !reduced()) {
      const az = 0.15 + 0.5 * Math.sin((now - state.t0) / 1000 * 0.28), cur = Math.atan2(off.x, off.z);
      const na = cur + (az - cur) * Math.min(1, dt * 1.5), rad = Math.hypot(off.x, off.z);
      off.x = Math.sin(na) * rad; off.z = Math.cos(na) * rad; moving = true;
    }
    camera.position.copy(controls.target).add(off);
    if (state.person) person.rotation.y = Math.atan2(camera.position.x - person.position.x, camera.position.z - person.position.z);
    if (controls.update()) moving = true;
    if (!moving) return;

    renderer.render(scene, camera);
    if (state.dims) {
      const w = container.clientWidth, h = container.clientHeight;
      dimLabels.forEach(l => { const p = l.at.clone().project(camera); l.el.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * w).toFixed(1)}px,${((1 - p.y) / 2 * h).toFixed(1)}px)`; });
    }
  }
  let raf = requestAnimationFrame(tick);

  // picking
  function pick(e) {
    if (!state.unit) return null;
    const r = canvas.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const h = ray.intersectObjects(state.unit.hits, false)[0];
    return h ? h.object : null;
  }
  if (opts.interactive) {
    let down = null;
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || down) return;
      const h = pick(e);
      if (h === state.hover) return;
      if (state.hover) state.hover.material.opacity = 0;
      state.hover = h; if (h) h.material.opacity = 0.2;
      canvas.style.cursor = h ? 'pointer' : 'grab'; state.dirty = true;
    });
    canvas.addEventListener('pointerleave', () => { if (state.hover) { state.hover.material.opacity = 0; state.hover = null; state.dirty = true; } });
    canvas.addEventListener('pointerup', e => {
      const moved = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6; down = null;
      if (moved) return;
      const h = pick(e); if (h && opts.onPick) opts.onPick(h.userData.key);
    });
    canvas.addEventListener('pointercancel', () => { down = null; });
  }
  controls.addEventListener('start', () => { state.dragging = true; canvas.classList.add('is-dragging'); });
  controls.addEventListener('end', () => { state.dragging = false; canvas.classList.remove('is-dragging'); });

  const onTexture = () => { state.dirty = true; };
  window.addEventListener('mjera:texture', onTexture);
  const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(container);
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(([en]) => { state.visible = en.isIntersecting; if (en.isIntersecting) { last = performance.now(); state.dirty = true; } }) : null;
  if (io) io.observe(container);
  resize();

  return {
    canvas, update,
    setOpen(v) { state.openGoal = v ? 1 : 0; },
    set(o) {
      if (o.person != null) { state.person = !!o.person; person.visible = state.person; }
      if (o.dims != null) { state.dims = !!o.dims; dimLines.visible = state.dims; labels.hidden = !state.dims; }
      frameCamera(); state.dirty = true;
    },
    resize,
    renderNow(snapOpen) { if (snapOpen != null) { state.open = state.openGoal = snapOpen; applyMovers(); } controls.update(); renderer.render(scene, camera); },
    destroy() { cancelAnimationFrame(raf); window.removeEventListener('mjera:texture', onTexture); if (ro) ro.disconnect(); if (io) io.disconnect(); if (state.unit) dispose(state.unit.root); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); labels.remove(); }
  };
}

/** Renders designs to still images with one temporary context. Returns PNG data URLs (or null). */
function thumbnails(designs, w, h, azimuth) {
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${w}px;height:${h}px;`;
  document.body.appendChild(box);
  const v = create(box, { azimuth: azimuth == null ? 0.5 : azimuth });
  if (!v) { box.remove(); return designs.map(() => null); }
  const out = designs.map(d => { try { v.update(d, { snap: true }); v.renderNow(0); return v.canvas.toDataURL('image/png'); } catch (e) { return null; } });
  v.destroy(); box.remove();
  return out;
}

if (supported()) {
  window.MJERA = window.MJERA || {};
  window.MJERA.view3d = { create, thumbnails, preload, revision: T.REVISION };
}
