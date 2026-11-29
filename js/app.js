(function () {
  const C = MJERA.config;
  const t = (...a) => MJERA.t(...a);
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const productById = id => C.products.find(p => p.id === id);

  // Choices that survive a change of product
  const SHARED = { material: 'mel', color: 'oak', seed: 7, delivery: 'pg', assembly: true };
  const defaultsFor = id => { const p = productById(id); return { product: p.id, ...p.defaults, doors: [...p.defaults.doors], drawers: [...p.defaults.drawers] }; };
  const DEFAULT = { ...SHARED, ...defaultsFor(C.products[0].id) };

  let state = loadState();
  const ui = { dims: true, person: true, view3d: false, open: false };   // view-only toggles, not saved in the link
  let model = null;
  let viewer = null, heroViewer = null, drawnProduct = null;
  const still = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  let shownProduct = null;

  // ---------- state & URL ----------
  function encode(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/=+$/, ''); }
  function decode(str) { return JSON.parse(decodeURIComponent(escape(atob(str)))); }

  function loadState() {
    const m = location.hash.match(/d=([A-Za-z0-9+/_-]+)/);
    if (m) {
      try {
        const d = decode(m[1].replace(/-/g, '+').replace(/_/g, '/'));
        const id = productById(d.product) ? d.product : 'shelf';   // links from before the range existed are shelves
        return sanitize({ ...SHARED, ...defaultsFor(id), ...d, product: id });
      } catch (e) { /* ignore */ }
    }
    return { ...DEFAULT };
  }
  function sanitize(s) {
    const p = MJERA.layout.product(s);
    const L = p.limits;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, Number(v) || a));
    const keys = v => Array.isArray(v) ? v.filter(k => typeof k === 'string').slice(0, 200) : [];
    s.product = p.id;
    s.width = clamp(s.width, L.width.min, L.width.max);
    s.height = clamp(s.height, L.height.min, L.height.max);
    if (!L.depths.includes(Number(s.depth))) s.depth = p.defaults.depth;
    if (!C.styles.some(x => x.id === s.style) || (p.styles && !p.styles.includes(s.style))) s.style = 'raster';
    const mat = C.materials.find(m => m.id === s.material) || C.materials[0];
    s.material = mat.id;
    if (!mat.colors.some(c => c.id === s.color)) s.color = mat.colors[0].id;
    if (!p.bases.includes(s.base)) s.base = p.bases[0];
    if (p.forceBack) s.back = true;
    s.density = clamp(s.density, 0, 100);
    s.doors = keys(s.doors);
    s.drawers = keys(s.drawers);
    return s;
  }
  function shareUrl() {
    const enc = encode(state).replace(/\+/g, '-').replace(/\//g, '_');
    return location.href.split('#')[0] + '#d=' + enc;
  }

  // ---------- model ----------
  function modelFor(s) {
    const range = MJERA.layout.rowRange(s);
    s.rows = Math.min(range.max, Math.max(range.min, s.rows));
    const design = MJERA.layout.build(s);
    s.doors = design.doors; s.drawers = design.drawers;   // drop fronts whose bay no longer exists
    const cut = MJERA.cutlist.build(design);
    const nest = MJERA.nesting.nest(design, cut);
    const price = MJERA.pricing.compute(design, cut, nest, s);
    return { state: s, design, cut, nest, price };
  }
  function compute() { model = modelFor(state); return model; }

  // Smallest, plainest version of a product in the cheapest material
  function fromPrice(p) {
    const L = p.limits;
    return modelFor({ ...SHARED, ...defaultsFor(p.id), width: L.width.min, height: L.height.min, depth: L.depths[0], rows: 1,
      material: C.materials[0].id, color: C.materials[0].colors[0].id, base: p.bases.includes('none') ? 'none' : p.bases[0],
      doors: [], drawers: [], delivery: 'pickup', assembly: false }).price.made;
  }
  const showcase = p => MJERA.layout.build({ ...SHARED, ...defaultsFor(p.id), ...p.show });

  // ---------- UI building ----------
  function buildControls() {
    relabel();
    $('#styles').addEventListener('click', e => {
      const b = e.target.closest('[data-style]'); if (!b) return;
      set({ style: b.dataset.style });
    });
    $('#products').addEventListener('click', e => { const b = e.target.closest('[data-product]'); if (b) pickProduct(b.dataset.product); });
    $('#range-grid').addEventListener('click', e => {
      const b = e.target.closest('[data-product]'); if (!b) return;
      pickProduct(b.dataset.product);
      $('#configure').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    ['width', 'height', 'rows', 'density'].forEach(id => $('#' + id).addEventListener('input', e => set({ [id]: Number(e.target.value) })));

    seg('#depth', v => set({ depth: Number(v) }));
    seg('#material', v => {
      const m = C.materials.find(x => x.id === v);
      set({ material: v, color: m.colors.some(c => c.id === state.color) ? state.color : m.colors[0].id });
    });
    seg('#base', v => set({ base: v }));
    $('#colors').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) set({ color: b.dataset.v }); });
    $('#back').addEventListener('change', e => set({ back: e.target.checked }));
    $('#assembly').addEventListener('change', e => set({ assembly: e.target.checked }));
    $('#delivery').addEventListener('change', e => set({ delivery: e.target.value }));
    $('#shuffle').addEventListener('click', () => set({ seed: Math.floor(Math.random() * 1e6) }));
    $('#clear-doors').addEventListener('click', () => set({ doors: [], drawers: [] }));

    // Tap a bay: open → door → drawer (where one fits) → open
    $('#preview').addEventListener('click', e => { const hit = e.target.closest('.hit'); if (hit) cycleFront(hit.dataset.key); });

    $$('.stage .tab').forEach(tab => tab.addEventListener('click', () => {
      $$('.stage .tab').forEach(x => { x.classList.toggle('is-active', x === tab); x.setAttribute('aria-selected', x === tab); });
      $$('.view').forEach(v => v.classList.toggle('is-active', v.id === 'view-' + tab.dataset.view));
    }));

    document.addEventListener('click', e => {
      const b = e.target.closest('[data-open]'); if (!b) return;
      MJERA.manual.open(b.dataset.open === 'labels' ? MJERA.manual.labelsHtml(model) : MJERA.manual.manualHtml(model));
    });
    $('#btn-export').addEventListener('click', openExport);
    $('#btn-pay').addEventListener('click', pay);
    $('#btn-order').addEventListener('click', openOrder);
    $('#btn-share').addEventListener('click', () => copy(shareUrl(), t('Link copied — share or bookmark it.')));
    $('#order-form').addEventListener('submit', submitOrder);
    $$('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
    $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

    // Mobile: one setting at a time under the pinned preview
    $('#ctrl-tabs').addEventListener('click', e => {
      const b = e.target.closest('[data-p]'); if (!b) return;
      setParam(b.dataset.p);
      b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      const top = $('.stage').getBoundingClientRect().top + window.scrollY - headerHeight();
      if (window.scrollY > top + 2) window.scrollTo({ top, behavior: 'smooth' });
    });
    setParam('width');

    // − / + steppers
    $('.panel').addEventListener('click', e => {
      const b = e.target.closest('.step'); if (!b) return;
      const input = $('#' + b.dataset.for);
      const v = Math.min(Number(input.max), Math.max(Number(input.min), Number(input.value) + Number(b.dataset.d)));
      set({ [b.dataset.for]: v });
    });

    // Preview tools
    const toggle = (btn, key) => btn.addEventListener('click', () => {
      ui[key] = !ui[key]; btn.setAttribute('aria-pressed', ui[key]); set({});
    });
    toggle($('#tg-person'), 'person');
    toggle($('#tg-dims'), 'dims');
    toggle($('#tg-3d'), 'view3d');
    toggle($('#tg-open'), 'open');
    $('#pv-share').addEventListener('click', () => copy(shareUrl(), t('Link copied — share or bookmark it.')));
    $('#btn-parts').addEventListener('click', () => { showParts('cutlist'); $('#dlg-parts').showModal(); });
    $('#parts-tabs').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) showParts(b.dataset.v); });
    $('#mbar-files').addEventListener('click', openExport);
    $('#mbar-order').addEventListener('click', openOrder);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => {
        $('#mbar').classList.toggle('show', en.isIntersecting);
        $('#mbar').setAttribute('aria-hidden', !en.isIntersecting);
      }, { rootMargin: '-30% 0px -30% 0px' }).observe($('#configure'));
    }

    // Drag handles on the preview
    const pv = $('#preview');
    let drag = null;
    pv.addEventListener('pointerdown', e => {
      const hd = e.target.closest('[data-handle]'); if (!hd) return;
      e.preventDefault();
      const ctm = pv.querySelector('svg').getScreenCTM();
      drag = { k: hd.dataset.handle, x: e.clientX, y: e.clientY, w: state.width, h: state.height, mmPx: 1 / ctm.a };
      pv.setPointerCapture(e.pointerId);
      pv.classList.add('dragging');
    });
    pv.addEventListener('pointermove', e => {
      if (!drag) return;
      const L = model.design.product.limits;
      const clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(v)));
      if (drag.k === 'w') set({ width: clamp(drag.w + 2 * (e.clientX - drag.x) * drag.mmPx / 10, L.width.min, L.width.max) });
      else set({ height: clamp(drag.h - (e.clientY - drag.y) * drag.mmPx / 10, L.height.min, L.height.max) });
    });
    const endDrag = () => { drag = null; pv.classList.remove('dragging'); };
    pv.addEventListener('pointerup', endDrag);
    pv.addEventListener('pointercancel', endDrag);

    const mail = $('#footer-mail'); mail.textContent = C.contactEmail; mail.href = 'mailto:' + C.contactEmail;
  }

  function cycleFront(k) {
    const cell = model.design.rows.flatMap(r => r.cells).find(c => c.key === k);
    if (!cell) return;
    const without = a => a.filter(x => x !== k);
    if (!cell.front) set({ doors: state.doors.concat(k) });
    else if (cell.front === 'door' && cell.canDrawer) set({ doors: without(state.doors), drawers: state.drawers.concat(k) });
    else set({ doors: without(state.doors), drawers: without(state.drawers) });
  }

  function pickProduct(id) {
    if (id === state.product || !productById(id)) return;
    // In 3D the parts dropping into place are the transition; in 2D the page cross-fades.
    if (document.startViewTransition && !still() && !(viewer && ui.view3d)) document.startViewTransition(() => { Object.assign(state, defaultsFor(id)); render(); });
    else set(defaultsFor(id));
  }

  // ---------- 3D ----------
  function init3d() {
    if (!MJERA.view3d) return;
    viewer = MJERA.view3d.create($('#preview3d'), { interactive: true, onPick: cycleFront });
    if (!viewer) return;
    ui.view3d = true;
    $('#tg-3d').hidden = false;

    // Hero: one piece at a time, slowly turning, opening and closing
    const order = ['sideboard', 'lowboard', 'wardrobe', 'wallboard', 'shelf'].map(productById);
    let i = 0, timers = [];
    const stage = $('#hero-visual');
    stage.innerHTML = ''; stage.classList.add('has-3d');
    heroViewer = MJERA.view3d.create(stage, { sway: true, azimuth: 0.45 });
    if (heroViewer) {
      const show = first => {
        const p = order[i];
        heroViewer.setOpen(false);
        heroViewer.update(showcase(p), { assemble: !first, snap: first });
        stage.dataset.product = p.id; heroChip();
        timers.forEach(clearTimeout);
        if (!still()) timers = [setTimeout(() => heroViewer.setOpen(true), 2600), setTimeout(() => heroViewer.setOpen(false), 5400)];
      };
      show(true);
      if (!still()) setInterval(() => { if (document.hidden) return; i = (i + 1) % order.length; show(false); }, 7600);
    } else heroFallback();

    // Range tiles: rendered stills instead of drawings
    const shown = C.products.map(showcase);
    MJERA.view3d.preload(shown.map(d => d.color)).then(() => {
      if (!thumbs) thumbs = MJERA.view3d.thumbnails(shown, 520, 650);
      paintThumbs();
    });
  }
  let thumbs = null;
  function paintThumbs() {
    if (!thumbs) return;
    C.products.forEach((p, k) => { const m = $(`#range-grid [data-product=${p.id}] .tile-media`); if (m && thumbs[k]) m.innerHTML = `<img src="${thumbs[k]}" alt="" loading="lazy">`; });
  }
  function heroFallback() { $('#hero-visual').innerHTML = MJERA.preview.unit(showcase(productById('sideboard')), null, { mini: true }); $('#hero-visual').dataset.product = 'sideboard'; }
  function heroChip() {
    const p = productById($('#hero-visual').dataset.product || 'sideboard');
    $('#hero-chip-name').textContent = t(p.name);
    $('#hero-chip-price').textContent = `${t('from')} €${fromPrice(p)}`;
  }

  function headerHeight() {
    const h = document.querySelector('.site-header');
    return getComputedStyle(h).position === 'sticky' ? h.offsetHeight : 0;
  }
  function setParam(k) {
    $$('#ctrl-tabs [data-p]').forEach(b => { b.classList.toggle('is-on', b.dataset.p === k); b.setAttribute('aria-selected', b.dataset.p === k); });
    $$('.panel [data-p]').forEach(el => el.classList.toggle('is-current', el.dataset.p === k));
  }
  function showParts(v) {
    $$('#parts-tabs [data-v]').forEach(b => b.classList.toggle('is-active', b.dataset.v === v));
    $('#parts-body').innerHTML = $('#view-' + v).innerHTML;
  }

  function money(v) { return v ? '€' + v : t('Free'); }
  // close-up of a wood decor for colour buttons
  const sw = c => { const u = c.image ? c.image.replace('.jpg', '-s.jpg') : MJERA.decor && MJERA.decor.swatch(c); return u ? `;background-image:url(${u});background-size:cover` : ''; };

  // Text built from config (re-run when the language changes)
  function relabel() {
    $('#products').innerHTML = C.products.map(p => `<button type="button" role="tab" data-product="${p.id}">${t(p.name)}</button>`).join('');
    $('#range-grid').innerHTML = C.products.map(p => {
      const L = p.limits;
      return `<button type="button" class="tile" data-product="${p.id}">
        <span class="tile-media">${MJERA.preview.unit(showcase(p), null, { mini: true })}</span>
        <span class="tile-text"><strong>${t(p.title)}</strong><span>${t(p.desc)}</span></span>
        <span class="tile-meta"><span>${L.width.min}–${L.width.max} × ${L.height.min}–${L.height.max} cm</span><span class="from">${t('from')} <b>€${fromPrice(p)}</b></span></span>
      </button>`;
    }).join('');
    $('#material-cards').innerHTML = C.materials.map(m => `<article class="mat">
      <div class="mat-swatches">${m.colors.map(c => `<i style="--c:${c.hex}${sw(c)}" title="${t(c.name)}"></i>`).join('')}</div>
      <h3>${t(m.short)}</h3>
      <p>${t(m.desc)}</p></article>`).join('');
    $('#styles').innerHTML = C.styles.map(s => {
      const demo = MJERA.layout.build({ ...SHARED, ...defaultsFor('shelf'), style: s.id, width: 140, height: 90, rows: 3, density: 55, base: 'none', doors: [], material: 'mel', color: 'oak-silk' });
      return `<button type="button" class="style-card" data-style="${s.id}">
        <span class="style-thumb">${MJERA.preview.unit(demo, null, { mini: true })}</span>
        <span class="style-name">${t(s.name)}</span><span class="style-desc">${t(s.desc)}</span></button>`;
    }).join('');
    $('#material').innerHTML = C.materials.map(m => `<button type="button" data-v="${m.id}">${t(m.short)}</button>`).join('');
    $('#material').hidden = C.materials.length < 2;      // nothing to switch between
    $('#ctrl-tabs [data-p=material]').hidden = C.materials.length < 2;
    $('#delivery').innerHTML = C.pricing.delivery.map(z => `<option value="${z.id}">${t(z.name)} — ${z.price ? '€' + z.price : t('free')}</option>`).join('');
    $('#hero-export-price').textContent = money(C.pricing.exportPackage);
    $('#plan-export-price').textContent = money(C.pricing.exportPackage);
    if (!heroViewer) heroFallback();
    heroChip();
    paintThumbs();
    shownProduct = null;
  }

  // Controls that depend on the product
  function syncProduct(p) {
    if (shownProduct === p.id) return;
    shownProduct = p.id;
    const L = p.limits;
    Object.assign($('#width'), { min: L.width.min, max: L.width.max, step: 1 });
    Object.assign($('#height'), { min: L.height.min, max: L.height.max, step: 1 });
    $('#depth').innerHTML = L.depths.map(d => `<button type="button" data-v="${d}">${d} cm</button>`).join('');
    $('#base').innerHTML = p.bases.map(b => `<button type="button" data-v="${b}">${t({ none: 'None', plinth: 'Plinth', legs: 'Legs' }[b])}</button>`).join('');
    $('#base-field').hidden = p.bases.length < 2;
    $('#back-row').hidden = !!p.forceBack;
    const oneStyle = !!p.styles && p.styles.length < 2;
    $('#group-style').hidden = oneStyle;
    $('#ctrl-tabs [data-p=style]').hidden = oneStyle;
    if (oneStyle && $('#ctrl-tabs [data-p=style]').classList.contains('is-on')) setParam('width');
    $$('#products [data-product]').forEach(b => { b.classList.toggle('is-on', b.dataset.product === p.id); b.setAttribute('aria-selected', b.dataset.product === p.id); });
  }

  function seg(sel, onPick) {
    $(sel).addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) onPick(b.dataset.v); });
  }
  function markSeg(sel, v) { $$(sel + ' [data-v]').forEach(b => b.classList.toggle('is-on', b.dataset.v === String(v))); }

  // ---------- render ----------
  let raf = 0;
  function set(patch) {
    Object.assign(state, patch);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }

  function render() {
    sanitize(state);
    const { design, cut, nest, price } = compute();
    const s = state, p = design.product;
    syncProduct(p);

    $$('.style-card').forEach(b => b.classList.toggle('is-on', b.dataset.style === s.style));
    $('#shuffle').hidden = s.style !== 'mosaic';
    $('#width').value = s.width; $('#width-out').textContent = s.width + ' cm';
    $('#height').value = s.height; $('#height-out').textContent = s.height + ' cm';
    Object.assign($('#rows'), { min: design.rowRange.min, max: design.rowRange.max, value: design.R });
    $('#rows').disabled = design.rowRange.min === design.rowRange.max;
    $('#rows-out').textContent = design.hangRow >= 0
      ? t('{n} · rail {h} cm', { n: design.R, h: Math.round(design.heights[design.hangRow] / 10) })
      : `${design.R} · ${Math.round(design.h / 10)} cm`;
    $('#density').value = s.density;
    const bays = design.rows.reduce((n, r) => n + r.cells.length, 0);
    $('#density-out').textContent = t('Bays: {n}', { n: bays });
    markSeg('#depth', s.depth); markSeg('#material', s.material); markSeg('#base', s.base);
    $('#material-desc').textContent = t(design.material.desc);
    $('#colors').innerHTML = design.material.colors.map(c =>
      `<button type="button" class="swatch${c.id === s.color ? ' is-on' : ''}" data-v="${c.id}" style="--c:${c.hex}${sw(c)}" title="${t(c.name)}" aria-label="${t(c.name)}"></button>`).join('');
    $('#color-name').textContent = t(design.color.name) + (design.color.code ? ` · ${design.material.maker} ${design.color.code}` : '');
    $('#back').checked = s.back;
    $('#assembly').checked = s.assembly;
    $('#delivery').value = s.delivery;
    $('#clear-doors').hidden = !(s.doors.length + s.drawers.length);
    $('#fronts-note').textContent = t(design.runner ? 'Tap a compartment to change its front: open, door, drawer.' : 'Tap a compartment to add or remove a door. Drawers need more depth.');

    const in3d = !!viewer && ui.view3d;
    $('#preview3d').hidden = !in3d; $('#preview').hidden = in3d;
    $('#tg-open').hidden = !in3d;
    if (in3d) {
      viewer.update(design, { assemble: drawnProduct !== null && drawnProduct !== p.id });
      viewer.set({ person: ui.person, dims: ui.dims });
      viewer.setOpen(ui.open);
    } else $('#preview').innerHTML = MJERA.preview.unit(design, cut, { interactive: true, dims: ui.dims, person: ui.person });
    drawnProduct = p.id;
    $('#hint-text').textContent = t(in3d ? 'Drag to look around. Tap a compartment to change its front.' : 'Tap a compartment to change its front. Drag the round handles to resize.');
    $('#readout').textContent = `${t(p.name)} · ${s.width} × ${s.height} × ${s.depth} cm`;
    $('#warnings').innerHTML = design.warnings.concat(nest.flatMap(g => g.oversize.map(q => t("{id} ({L}×{W}) doesn't fit on a stock sheet.", { id: q.id, L: q.L, W: q.Wd }))))
      .map(w => `<li>${w}</li>`).join('');

    renderCutlist(design, cut, nest);
    renderSheets(nest);

    $('#price-export').textContent = money(price.exportPackage);
    $('#price-made').textContent = price.made;
    $('#breakdown').innerHTML = price.lines.map(l => `<dt>${l.label}</dt><dd>€${l.value}</dd>`).join('');
    $('#assembly-price').textContent = '+€' + Math.round(C.pricing.assembly.base + cut.parts.length * C.pricing.assembly.perPart);
    $('#price-total').textContent = price.total;
    $('#mbar-total').textContent = price.total;
    $('#mbar-files-price').textContent = money(price.exportPackage);
    $('#pv-total').textContent = price.total;
    $('#pv-sub').textContent = `${t(p.name)} · ${s.width} × ${s.height} × ${s.depth} cm · ${t(s.assembly ? 'delivered & assembled' : 'delivered')}`;
    ['width', 'height', 'rows', 'density'].forEach(id => { const el = $('#' + id); el.style.setProperty('--p', ((el.value - el.min) / ((el.max - el.min) || 1) * 100) + '%'); });
    $$('.step').forEach(b => {
      const input = $('#' + b.dataset.for);
      b.disabled = input.disabled || (Number(b.dataset.d) < 0 ? Number(input.value) <= Number(input.min) : Number(input.value) >= Number(input.max));
    });

    try { history.replaceState(null, '', '#d=' + encode(state).replace(/\+/g, '-').replace(/\//g, '_')); } catch (e) { /* file:// */ }
  }

  function renderCutlist(design, cut, nest) {
    const groups = MJERA.cutlist.grouped(cut);
    const sheets = nest.reduce((n, g) => n + g.sheets.length, 0);
    const sw = k => `<i class="kind" style="background:${MJERA.preview.PART_COLORS[k] || '#ddd'}"></i>`;
    $('#view-cutlist').innerHTML = `
      <div class="stats">
        <div><strong>${cut.parts.length}</strong><span>${t('Panels')}</span></div>
        <div><strong>${sheets}</strong><span>${t('Sheets')}</span></div>
        <div><strong>${cut.holes}</strong><span>${t('Holes')}</span></div>
        <div><strong>${cut.edgeMeters ? cut.edgeMeters.toFixed(1) + ' m' : '—'}</strong><span>${t('Edge banding')}</span></div>
      </div>
      <div class="table-wrap"><table class="cut-table">
        <thead><tr><th>${t('Part')}</th><th>${t('IDs')}</th><th class="num">${t('Qty')}</th><th class="num">${t('L × W × T (mm)')}</th></tr></thead>
        <tbody>${groups.map(g => `<tr><td>${sw(g.kind)}${t(g.name)}</td><td class="ids">${g.ids.join(' ')}</td><td class="num">${g.qty}</td><td class="num">${g.L} × ${g.Wd} × ${g.T}</td></tr>`).join('')}</tbody>
      </table></div>
      <h3 class="sub">${t('Hardware')}</h3>
      <div class="table-wrap"><table class="cut-table"><tbody>${cut.hardware.map(h => `<tr><td>${t(h.name, h.vars)}</td><td class="num">${h.qty}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">${t('Length (L) runs along the grain{fixed}. Full drilling coordinates are in the cut-file package.', { fixed: cut.grain ? t(' — grain direction is fixed for this material') : '' })}</p>
      <p><button type="button" class="btn btn-ghost btn-small" data-open="manual">${t('Open assembly manual')}</button> <button type="button" class="btn btn-ghost btn-small" data-open="labels">${t('Part labels')}</button></p>`;
  }

  function renderSheets(nest) {
    let i = 0;
    $('#view-sheets').innerHTML = nest.map(g => `<h3 class="sub">${g.label} <span class="muted">· ${g.sheets.length} × ${g.sheet[0]}×${g.sheet[1]} mm</span></h3>` +
      g.sheets.map(s => `<div class="sheet">${MJERA.preview.sheet(s, i++, g.label)}</div>`).join('')).join('');
  }

  // ---------- dialogs ----------
  function openExport() {
    const { cut, nest, price } = model;
    $('#x-parts').textContent = t('Panels: {n}', { n: cut.parts.length });
    $('#x-holes').textContent = t('Holes: {n}', { n: cut.holes });
    $('#x-sheets').textContent = t('Sheet layouts: {n}', { n: nest.reduce((n, g) => n + g.sheets.length, 0) });
    const free = !price.exportPackage;
    $('#x-price').textContent = free ? t('Download for free') : t('Pay €{p} & download', { p: price.exportPackage });
    $('#demo-note').hidden = !free && !!C.checkoutUrl;
    if (!free && !C.checkoutUrl) $('#demo-note').textContent = t("Demo mode: payment isn't connected yet, so the download is free.");
    $('#dlg-export').showModal();
  }

  async function pay() {
    if (C.checkoutUrl && C.pricing.exportPackage) {
      // Real flow: send the customer to checkout; the success page re-opens the design via #d=… and calls downloadPackage.
      localStorage.setItem('mjera-pending-export', shareUrl());
      location.href = C.checkoutUrl + (C.checkoutUrl.includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(encode(state).slice(0, 200));
      return;
    }
    await MJERA.exporter.downloadPackage(model);
    $('#dlg-export').close();
    toast(t('Package downloaded.'));
  }

  function openOrder() {
    $('#order-summary').textContent = MJERA.exporter.summaryText(model, true);
    $('#dlg-order').showModal();
  }

  function submitOrder(e) {
    e.preventDefault();
    const via = (e.submitter && e.submitter.dataset.via) || 'email';
    const f = new FormData(e.target);
    const who = ['name', 'phone', 'email', 'city', 'address', 'notes'].map(k => f.get(k) ? `${t({ name: 'Name', phone: 'Phone', email: 'Email', city: 'Town', address: 'Address', notes: 'Notes' }[k])}: ${f.get(k)}` : '').filter(Boolean).join('\n');
    const body = `${t('New order request')}\n\n${MJERA.exporter.summaryText(model, true)}\n\n${who}`;
    const subject = t('Order request — {product} {dims}', { product: t(model.design.product.name), dims: `${state.width}×${state.height}×${state.depth}` });
    if (via === 'whatsapp') window.open(`https://wa.me/${C.whatsapp}?text=${encodeURIComponent(body)}`, '_blank', 'noopener');
    else location.href = `mailto:${C.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    $('#dlg-order').close();
    toast(t('Thanks! Your request is ready to send.'));
  }

  // ---------- helpers ----------
  function copy(text, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(msg), () => prompt(t('Copy this link:'), text));
  }
  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }

  MJERA.app = { shareUrl, modelFor, defaultsFor, get model() { return model; }, get state() { return state; } };

  // Page polish: header line once scrolled, sections fade in as they arrive
  function polish() {
    const header = $('.site-header');
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    if (!('IntersectionObserver' in window) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
    $$('.section-head, .section-lede, .tiles, .mats, .fittings, .steps, .plans, .faq details').forEach(el => { el.classList.add('reveal'); io.observe(el); });
  }

  document.addEventListener('DOMContentLoaded', () => {
    buildControls();
    $('#hero-chip').addEventListener('click', () => { pickProduct($('#hero-visual').dataset.product); $('#configure').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    init3d();
    render();
    polish();
    document.addEventListener('mjera:lang', () => { relabel(); render(); MJERA.i18n.apply(document.body); });
  });
})();
