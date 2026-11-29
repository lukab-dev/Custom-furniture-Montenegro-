/*
 * Hardware catalogue: every fitting the engine counts, with maker, article number,
 * placeholder price and the dimensions that drive drilling and drawer sizes.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │  To change brand, set `active` below.                                  │
 * │  To add a brand, copy a block under `brands`. Only list the items and   │
 * │  specs that differ: anything missing falls back to `common`.           │
 * └──────────────────────────────────────────────────────────────────────────┘
 *
 * Item:  { name, maker, article, price, verify? }
 *   name     English description; translated via MJERA.t (add new names to js/i18n.js).
 *            May contain {vars} the engine fills in (e.g. {l} = runner length).
 *   article  Order number. {nl} is replaced with the runner's nominal length.
 *   price    Net EUR per unit listed (a pair counts as one unit for runners). PLACEHOLDERS.
 *   verify   true = article or dimension still to be confirmed with the supplier
 *            before the first real order. Shown as "(check)" in hardware.csv.
 *
 * Specs are read by js/layout.js (runner lengths) and js/cutlist.js (drilling, drawer boxes).
 */
window.MJERA = window.MJERA || {};

(function () {
  const HW = {
    active: 'blum',          // ← 'blum' or 'generic'

    // Connectors, screws, legs and wall fixings: the same whatever brand the hinges and runners are.
    common: {
      items: {
        cam:        { name: 'Minifix 15 cam + bolt + cover cap', maker: 'Häfele', article: '', price: 0.35 },
        dowel:      { name: 'Beech dowel Ø8×35', maker: '', article: '', price: 0.03 },
        backScrew:  { name: 'Back screw 3.5×16 countersunk', maker: '', article: '', price: 0.03 },
        plateScrew: { name: 'Euro screw 6.3×13 (hinge plates, in Ø5 holes)', maker: '', article: '', price: 0.04 },
        cupScrew:   { name: 'Chipboard screw 3.5×15 (hinge cups)', maker: '', article: '', price: 0.03 },
        screw4x16:  { name: 'Chipboard screw 4×16 (runners, openers, rail supports, legs)', maker: '', article: '', price: 0.03 },
        frontScrew: { name: 'Drawer-front screw 4×30', maker: '', article: '', price: 0.05 },
        rail:       { name: 'Wardrobe rail with 2 supports (cut to bay width)', maker: '', article: '', price: 6 },
        leg:        { name: 'Steel leg {h} mm', maker: '', article: '', price: 6 },
        bracket:    { name: 'Angle bracket 30 mm + screws (plinth to bottom)', maker: '', article: '', price: 0.4 },
        wallFix:    { name: 'Wall L-bracket + screw + universal plug', maker: '', article: '', price: 1.5 },
        hanger:     { name: 'Concealed cabinet hanger + wall rail', maker: '', article: '', price: 7 }
      },
      specs: {
        // Hinges per door leaf by door height (mm): first row whose `upTo` fits.
        hingesPerDoor: [{ upTo: 900, n: 2 }, { upTo: 1600, n: 3 }, { upTo: 2000, n: 4 }, { upTo: Infinity, n: 5 }],
        screws: { plate: 2, cup: 2, runnerPerSide: 3, opener: 2, railSupport: 2, leg: 4 },
        pilot: { d: 2.5, depth: 8 },   // pilot holes for chipboard screws (8 + 8 < 18: safe from both faces)
        // Wardrobe rail support: 60 mm below the shelf above, centred front to back.
        // holes: [along the wall's height, across the depth] from that point.
        railSupport: { below: 60, holes: [[-12, 0], [12, 0]], verify: true }
      }
    },

    brands: {
      // ── Blum ─────────────────────────────────────────────────────────────
      // Push-to-open doors: CLIP top free-swinging hinges + TIP-ON (soft-close hinges fight TIP-ON).
      // Drawers: TANDEM 19 mm (for 17–19 mm wooden sides) with integrated TIP-ON, undermount.
      blum: {
        name: 'Blum',
        items: {
          hinge:       { name: 'Hinge 110°, inset, free-swinging (for push-to-open)', maker: 'Blum CLIP top', article: '70T3750', price: 3.0, verify: true },
          plate:       { name: 'Hinge mounting plate, cruciform, 0 mm, screw-on', maker: 'Blum CLIP', article: '175H3100', price: 1.2, verify: true },
          opener:      { name: 'Push-to-open unit for doors, short, with magnet', maker: 'Blum TIP-ON', article: '956.1004', price: 6.5 },
          openerLong:  { name: 'Push-to-open unit for doors, long, with magnet (tall doors)', maker: 'Blum TIP-ON', article: '956A1004', price: 8.5 },
          adapter:     { name: 'In-line adapter plate for push-to-open unit', maker: 'Blum TIP-ON', article: '956.1201', price: 1.5 },
          adapterLong: { name: 'In-line adapter plate for push-to-open unit, long', maker: 'Blum TIP-ON', article: '956A1201', price: 1.8, verify: true },
          runner:      { name: 'Undermount runner {l} mm, full extension, push-to-open (pair)', maker: 'Blum TANDEM 560F', article: '560F{nl}', price: 28, verify: true },
          lock:        { name: 'Front locking devices for undermount runners (pair)', maker: 'Blum TANDEM', article: '', price: 2.5, verify: true }
        },
        specs: {
          // Cup boring: Ø35 × 13, cup centre 22.5 mm from the door edge (boring distance 5 mm).
          // cupScrews: 45/9.5 pattern for screw-on cups (±22.5 along the edge, 9.5 further in than the cup centre).
          hinge: { cupD: 35, cupDepth: 13, cupY: 22.5, cupScrews: [[-22.5, 9.5], [22.5, 9.5]], plateLine: 37, plateHoles: [[-16, 0], [16, 0]], plateD: 5, plateDepth: 12, pairOffset: 16 },
          // TIP-ON on an in-line adapter plate: set back 22 mm + door thickness, `fromTop` below the top of the door.
          // Single doors: on the wall opposite the hinges. Pairs: under the shelf above, 60 mm each side of the centre.
          opener: { kind: 'tipon', longOver: 1200, setback: 22, fromTop: 80, holes: [[0, 0], [0, 17]], verify: true },
          runner: {
            mount: 'under',
            lengths: [550, 500, 450, 400, 350, 300, 250],
            rearClear: 3,            // inside depth behind the inset front ≥ NL + rearClear
            innerDeduct: 49,         // inside box width = bay − 49 (19 mm series)
            lengthDeduct: 10,        // box (side) length = NL − 10
            bottomRecess: 13,        // drawer bottom sits in a groove, 13 mm up from the side's lower edge
            groove: { depth: 8, extra: 0.5 },
            lift: 15,                // lower edge of box sides above the bay floor
            sideMaxT: 19,
            // Cabinet-profile screw holes on the bay walls: `height` above the bay floor, along the depth at
            // front thickness + `front` + 37, then on the 32 mm grid (front, middle, rear).
            wallHoles: { height: 21, front: 3, verify: true }
          }
        }
      },

      // ── Generic (any maker) ───────────────────────────────────────────────
      // Side-mounted ball-bearing runners and a separate push latch. No article numbers.
      generic: {
        name: 'Generic',
        items: {
          hinge:   { name: 'Clip-on cup hinge 35 mm, inset, free-swinging (for push-to-open)', maker: '', article: '', price: 2.4 },
          plate:   { name: 'Hinge mounting plate, in-line, 0 mm', maker: '', article: '', price: 0.8 },
          opener:  { name: 'Push-to-open latch', maker: '', article: '', price: 3.5 },
          runner:  { name: 'Full-extension drawer runner {l} mm, push-to-open (pair)', maker: '', article: '', price: 9 }
        },
        specs: {
          hinge: { cupD: 35, cupDepth: 13, cupY: 22.5, cupScrews: [[-22.5, 9.5], [22.5, 9.5]], plateLine: 37, plateHoles: [[0, 0], [0, 32]], plateD: 5, plateDepth: 12, pairOffset: 16 },
          opener: { kind: 'latch', setback: 22, fromTop: 80, holes: [[0, 0]], verify: true },
          runner: {
            mount: 'side',
            lengths: [500, 450, 400, 350, 300, 250],
            rearClear: 10,
            sideGap: 13,             // 12.7 mm per side, rounded up
            lift: 15,
            wallHoles: { height: 45, front: 2, verify: true }
          }
        }
      }
    }
  };

  const brand = () => HW.brands[HW.active] || HW.brands.generic;

  // Merged item or spec: brand first, then common.
  function item(id) { return brand().items[id] || HW.common.items[id] || null; }
  function spec(key) { return brand().specs[key] || HW.common.specs[key]; }

  // One hardware-list line. vars fill {placeholders} in the name; nl fills {nl} in the article.
  function line(id, qty, vars, nl) {
    const it = item(id);
    if (!it) return null;
    return {
      id, qty, vars,
      name: it.name,
      maker: it.maker || '',
      article: (it.article || '').replace('{nl}', nl ? String(nl / 10).padStart(2, '0') + '00' : ''),
      price: it.price || 0,
      verify: !!it.verify
    };
  }

  function hingesFor(doorHeight) {
    return spec('hingesPerDoor').find(r => doorHeight <= r.upTo).n;
  }

  MJERA.hardware = Object.assign(HW, { brand, item, spec, line, hingesFor });
})();
