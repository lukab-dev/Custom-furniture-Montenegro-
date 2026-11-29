/*
 * Wood decors, drawn in code.
 *
 * Each wood decor in config.js has a `wood` recipe written after looking at the maker's swatch:
 * its light and dark tones, how broad the plank bands are, how much the grain arches, how fine the
 * pore lines are, and whether it has cracks, knots or walnut-style ribbon stripes. This file turns
 * a recipe into a seamless texture. No supplier image is used or shipped.
 *
 * MJERA.decor.canvas(color, w, h, span) -> <canvas>
 *   span = [metres across the grain, metres along it] that the canvas covers (default 1 × 2, which tiles)
 * MJERA.decor.swatch(color) -> data URL of a small close-up, for colour buttons
 */
(function () {
  const TILE = [1, 2];     // metres covered by one full texture: across the grain, along it

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

  // Value noise that repeats every px × py cells, so the texture tiles.
  function noise(seed) {
    const perm = new Uint16Array(512); const r = rng(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const val = new Float32Array(256); for (let i = 0; i < 256; i++) val[i] = r();
    return function (x, y, px, py) {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const h = (a, b) => val[perm[(perm[a & 255] + b) & 255]];
      const a = h(x0, y0), b = h(x1, y0), c = h(x0, y1), d = h(x1, y1);
      return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
    };
  }

  function canvas(color, W, H, span) {
    const w = color.wood, s = span || TILE;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const img = g.createImageData(W, H), px = img.data;
    const n1 = noise(w.seed), n2 = noise(w.seed + 17), n3 = noise(w.seed + 43);
    const dark = rgb(w.dark), light = rgb(w.light);
    const bandF = w.band[0], bandC = w.band[1], fineF = w.fine[0], fineC = w.fine[1];
    const arch = w.arch || 0, stripeC = w.stripe ? w.stripe[1] : 0, stripeF = w.stripe ? w.stripe[0] : 1, pore = w.pore || 0;
    let sum = [0, 0, 0];
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H * s[1] / TILE[1];
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W * s[0] / TILE[0];
        // the grain wanders sideways as it runs along the board
        const wander = (n1(u * 3, v * 4, 3, 4) - 0.5) * 0.05 + (n2(u * 9, v * 10, 9, 10) - 0.5) * 0.014 + (n3(u * 30, v * 24, 30, 24) - 0.5) * 0.004;
        const uu = u + wander * (0.12 + arch);
        // broad plank-to-plank tone
        let t = 0.5 + bandC * ((n1(uu * bandF, v * 2, bandF, 2) * 0.7 + n2(uu * bandF * 3, v * 3, bandF * 3, 3) * 0.3) - 0.5);
        // growth rings: straight lines that open into arches where the cut crosses them
        if (arch) {
          const lift = n3(u * 2, v * 3, 2, 3);
          const ring = Math.sin((uu * 26 + lift * lift * 9 * arch) * 6.2832);
          t += 0.1 * arch * ring * (0.3 + 0.7 * n2(u * 4, v * 2, 4, 2));
        }
        // ribbon stripes (walnut)
        if (stripeC) { const q = n3(uu * stripeF, v, stripeF, 1); t += stripeC * (q * q * (3 - 2 * q) - 0.5); }
        // fine grain lines and pores
        // crisp lines: push the noise away from its middle so lines have edges instead of fading
        const f1 = n2(uu * fineF, v * 14, fineF, 14) - 0.5, f2 = n1(uu * fineF * 2, v * 34, fineF * 2, 34) - 0.5;
        t += fineC * (Math.sign(f1) * Math.pow(Math.abs(f1) * 2, 0.6) * 0.5 + f2 * 0.7);
        // pores: short dark dashes along the grain
        if (pore) { const q = n3(uu * 320, v * 240, 320, 240); if (q > 0.7) t -= pore * (q - 0.7) * 1.5; }
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const i = (y * W + x) * 4;
        for (let k = 0; k < 3; k++) { const c = dark[k] + (light[k] - dark[k]) * t; px[i + k] = c; sum[k] += c; }
        px[i + 3] = 255;
      }
    }
    // pull the average back onto the decor's measured colour
    const want = rgb(color.hex), cnt = W * H, off = sum.map((q, k) => want[k] - q / cnt);
    for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, px[i + k] + off[k]));
    g.putImageData(img, 0, 0);

    // cracks and knots, placed in metres so close-ups show the same ones; drawn wrapped so the tile stays seamless
    const r = rng(w.seed + 99), mx = W / s[0], my = H / s[1];
    const wrap = draw => { for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { g.save(); g.translate(ox * TILE[0] * mx, oy * TILE[1] * my); draw(); g.restore(); } };
    const mark = w.mark || '#1a120c';
    for (let i = 0; i < (w.cracks || 0); i++) {
      const cx = r() * TILE[0], cy = r() * TILE[1], len = 0.06 + r() * 0.22, lean = (r() - 0.5) * 0.02, wd = (0.0006 + r() * 0.0014) * mx, al = 0.35 + r() * 0.45;
      wrap(() => {
        g.strokeStyle = mark; g.lineCap = 'round';
        for (let k = 0; k < 3; k++) {       // tapered: a few strokes of shrinking length
          g.globalAlpha = al * (0.5 + k * 0.2); g.lineWidth = Math.max(0.6, wd * (1 - k * 0.3));
          const a = len * (1 - k * 0.3) / 2;
          g.beginPath(); g.moveTo((cx - lean) * mx, (cy - a) * my); g.quadraticCurveTo((cx + lean * 2) * mx, cy * my, (cx + lean) * mx, (cy + a) * my); g.stroke();
        }
      });
    }
    for (let i = 0; i < (w.knots || 0); i++) {
      const cx = r() * TILE[0], cy = r() * TILE[1], rad = (0.003 + r() * 0.006) * (w.knotSize || 1), al = (w.knotAlpha || 0.8) * (0.6 + r() * 0.4);
      wrap(() => {
        const X = cx * mx, Y = cy * my, R = rad * mx;
        g.save(); g.translate(X, Y); g.rotate((r() - 0.5) * 0.5); g.scale(1, 1.8 + r() * 1.4);
        let gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 5);      // darker halo of grain flowing round the knot
        gr.addColorStop(0, mark); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = al * 0.16; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * 5, 0, 6.2832); g.fill();
        gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
        gr.addColorStop(0, mark); gr.addColorStop(0.6, mark); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.globalAlpha = al; g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 6.2832); g.fill();
        g.restore();
      });
    }
    g.globalAlpha = 1;
    return cv;
  }

  const swatches = {};
  function swatch(color) {
    if (!color.wood) return null;
    if (!swatches[color.id]) { try { swatches[color.id] = canvas(color, 96, 96, [0.3, 0.3]).toDataURL('image/jpeg', 0.85); } catch (e) { return null; } }
    return swatches[color.id];
  }

  window.MJERA = window.MJERA || {};
  MJERA.decor = { canvas, swatch, TILE };
})();
