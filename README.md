# Mjera — furniture made to measure

*Mjera* means "measure" (*po mjeri* = made to measure). It's an online furniture designer for Montenegro. Everything is built from board materials with standard fittings, no solid wood (see [the Pickawood research](docs/research/pickawood.md)). The site sells on fit and quality: it never calls itself cheap or explains why prices are low.

## The range

| Product | Size (W × H, cm) | Depths (cm) | Notes |
|---|---|---|---|
| **Lowboard / TV unit** | 80–240 × 35–65 | 32 · 40 · 48 | Legs, plinth or none |
| **Sideboard** | 80–240 × 65–110 | 40 · 48 | Doors and drawers |
| **Shelf / bookcase** | 40–240 × 30–240 | 24 · 32 · 40 | Four patterns: Raster, Brick, Cascade, Mosaic |
| **Wall board** | 60–240 × 22–90 | 20 · 24 · 32 | Wall-hung on cabinet hangers; always has a back |
| **Wardrobe** | 50–240 × 180–240 | 45 · 60 | Low rows, one hanging row with rails, top row |

Materials, in price order (not shown as such on the site): **Dekor** (melamine board), **Multiplex** (birch plywood), **lacquered MDF**.

## How it works

1. **Design** — pick a product and set width, height, depth, rows and density. Tap a compartment to cycle its front: open → door → drawer. Choose material, colour and base.
2. **Cut files (flat price)** — download a ZIP with the cut list, drilling map, CNC files (one DXF per part face), nested sheet layouts, hardware list, assembly manual and part labels.
3. **Made for you** — order through us: we buy the boards, CNC cut and drill them, check every part, then deliver and (optionally) assemble. The price updates live.

It's a static site with no build step. Open `index.html` through any static server:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

It deploys as-is to GitHub Pages, Netlify, Cloudflare Pages and similar hosts.

## Design

One neutral palette with a single orange accent, Inter Tight for headings and Inter for text. Surfaces are separated by space and tone instead of borders. Furniture is drawn in one-point perspective from eye height, so low pieces show their top, with wood grain on the oak and walnut decors and a soft floor shadow. All tokens (colours, radii, type) are at the top of `css/styles.css`. Motion is limited to fade-ins and a cross-fade when switching product, and is switched off for visitors who ask for reduced motion.

## Languages

The site has two languages, switched with **EN | NAŠ** in the header:

- **EN:** English.
- **NAŠ ("Naš jezik"):** the local language, in Latin script and ijekavian, with wording common in Montenegro. It is deliberately not labelled with a national name. The page's `lang` attribute uses the neutral umbrella code `hbs-Latn`.

Browsers set to a regional language (sr, hr, bs, cnr, sh) open in NAŠ automatically; everyone else gets English. The choice is remembered, and `?lang=nas` or `?lang=en` forces one. All translations live in `js/i18n.js`. The site, order message, cut-file package (CSV headers, README), assembly manual and labels all follow the selected language. Any missing translation falls back to English.

## Project layout

| File | What it does |
|---|---|
| `js/i18n.js` | Translations (English → Naš jezik) and the language switch. |
| `js/config.js` | **Business settings**: the product range (limits and defaults per product), materials, sheet sizes, colours, prices, delivery zones, contact details. Start here. |
| `js/hardware.js` | **Hardware catalogue**: every fitting and screw with maker, article number and price, plus the hinge and runner dimensions that drive drilling and drawer sizes. Switch brand with `active` (`'blum'` or `'generic'`). |
| `js/layout.js` | Turns the design into rows, compartments and fronts (pattern algorithms and wardrobe row heights live here). |
| `js/cutlist.js` | Panels, edge banding, drilling coordinates and hardware. |
| `js/nesting.js` | Packs panels onto stock sheets (guillotine shelf packing, kerf + trim aware, respects grain). |
| `js/pricing.js` | Price estimate: sheets, finish, cutting, drilling, hardware, QC, margin and VAT. |
| `js/preview.js` | SVG renderers: perspective front view and sheet layouts. |
| `js/export.js` | Builds the cut-file package (CSV/SVG/JSON/DXF in a ZIP). |
| `js/dxf.js` | CNC export: one DXF (R12, mm) per part face, with layers named by machining (`DRILL_D8_Z12`, `HDRILL_D8_Z25`, `GROOVE_W8.5_Z8`, …). |
| `js/app.js` | UI, state, shareable links (`#d=…`), order and export dialogs. |

## Construction model

This follows the same principle as Tylko's system: full-width shelves, short verticals per row, built face-down row by row and labelled parts. It uses standard hardware that any local CNC/panel shop can drill.

- **Horizontals:** bottom, shelves and top run the full width in one piece. The longest part is the width, so units can be up to ceiling height.
- **Verticals per row:** two end panels plus the dividers, standing between two shelves. End panels use 2 × Ø8 dowels and a Minifix 15 cam lock per joint (cam on the inside face, bolt in the shelf). Dividers use dowels only and are held captive between the locked shelves.
- **Back:** an overlay back screwed to every shelf and panel through pre-drilled holes. It's split on a shelf line when taller than a sheet. Without backs, every row gets an end brace on each side to stop racking.
- **Hardware brand:** set in `js/hardware.js`. Blum is the default: CLIP top 110° free-swinging hinges with cruciform plates, TIP-ON for doors, and TANDEM 560F undermount runners with built-in TIP-ON. The `generic` brand uses side-mounted runners and a push latch. A brand only lists what differs; screws, connectors, legs and wall fixings are shared. Each brand also carries its own drilling and drawer dimensions, so switching it changes the cut list and drilling map too.
- **Doors:** inset, with 35 mm clip-on cup hinges (free-swinging, because spring or soft-close hinges fight push-to-open) and a push-to-open unit. Doors over 120 cm tall get the long TIP-ON. One door is hinged on the left wall of its bay. Bays wider than 60 cm get a pair; the right leaf's hinges sit 16 mm higher so plates on both faces of a divider never meet.
- **Drawers:** an inset front screwed to a glued box. With Blum TANDEM (undermount), the inside box width is the bay minus 49 mm, the box is 10 mm shorter than the runner, the bottom sits in a groove 13 mm up, and the back stands on the bottom. With side-mounted runners (generic), the bottom is screwed on from below and the box is the bay minus 26 mm. Drawers are offered where a runner fits (32 cm depth and up) and the bay is at most 40 cm high.
- **Wardrobes:** low 22 cm rows at the bottom, one tall hanging row (up to 150 cm, less in plywood so its back piece fits the sheet) with a rail in every bay, and a top row that takes the rest.
- **Base and wall fixing:** plinth (glued frame with angle brackets), steel legs, or none. Standing units taller than 60 cm get wall L-brackets on top of the top shelf (2, or 3 over 160 cm). Wall boards hang on concealed cabinet hangers and a wall rail.
- **Packages:** #1 shelves, #2 ends & dividers, #3 back, #4 doors & drawers, #5 base, #6 hardware.
- **Drilling:** every hole and groove is in `drilling.csv` and in `cnc/*.dxf`. That covers dowels, Minifix, hinge cups with screw pilots, hinge plates, back screws, drawer-front screws, drawer grooves, and pilots for runners, push-to-open adapters and rail supports. On shelves with rows above and below, the joints at the top of a row are shifted 16 mm from those at the bottom, so holes from the two faces never meet. Pilots are Ø2.5 × 8 mm, so they are safe from both faces of an 18 mm board, and push-to-open pilots slide along the part to avoid other holes. Not pre-drilled: TANDEM rear hooks and locking devices (use Blum's template), and legs, plinth brackets, wall brackets and hangers (fitted by hand).
- **Labels:** each part gets a sticker with its ID, package, ▼ FRONT edge and ◀ LEFT/BOTTOM end (`labels.html`).
- **Manual:** each design generates its own step-by-step manual (`assembly-manual.html`). It covers the bottom, then for every row the ends and dividers, the next shelf and the cams, followed by the back, the base, standing it up and wall fixing, then the doors. Drawings show the shelf as you see it while building: face-down, bottom towards the wall.

## Before going live

- [ ] **Calibrate every price in `js/config.js`** against real supplier and CNC quotes. The current numbers are placeholders.
- [ ] Set `contactEmail`, `whatsapp` and the domain.
- [ ] The file package is **free during the test phase** (`exportPackage: 0`). To charge again, set a price (e.g. 29).
- [ ] Connect payment for the file package: set `checkoutUrl` to a Stripe Payment Link (or similar). Until then the export runs in demo mode and is free.
- [ ] To make the export truly paid, move file generation server-side, or deliver the ZIP from the payment success page. Client-side code can always be bypassed.
- [ ] Replace the mailto/WhatsApp order hand-off with a form backend (e.g. Formspree, a Cloudflare Worker, or a small API) that stores orders.
- [ ] Have your workshop verify a cut list and drilling map on a test build, including the Minifix distance (34 mm) and the hinge plate set-back for your hinge brand. Check the pilot positions marked "check spec" in `drilling.csv` against real fittings: runner holes (`wallHoles` in `js/hardware.js`), TIP-ON adapter (`opener.holes`) and rail supports (`railSupport`).
- [ ] Ask the CNC shop which format and layer names their machine imports. The DXF layers can be renamed in `js/dxf.js`. Edge boring (`HDRILL_*`) needs horizontal drills or a separate boring machine.
- [ ] **Confirm every Blum article marked `verify: true` in `js/hardware.js`** (shown as "(check)" in `hardware.csv`) with your Blum dealer, and fill in the missing TANDEM locking-device number. In particular: the free-swinging inset hinge (70T3750), the plate (175H3100), the TANDEM 560F lengths and article suffix, and whether locking devices come with the runner.
- [ ] **Drawers are untested in a real build.** Check the TANDEM rules for 18 mm sides (inside width = bay − 49, box length = NL − 10, 13 mm bottom recess) against the 560F planning sheet. The rear-hook holes and runner screw holes are not pre-drilled; the manual says to use Blum's template. Wide drawers may need a TIP-ON synchronisation rod.
- [ ] Put real Blum prices into `js/hardware.js` (all current prices are placeholders).
- [ ] **Wall boards:** confirm the hanger type, its load rating and whether an 8 mm back is enough for the widest unit.
- [ ] **Wardrobes:** confirm that a hanging row built from separate end panels is stiff enough at 150 cm, and the rail support position.
- [ ] Have a native speaker proofread `js/i18n.js`.

## Research

- [Pickawood](docs/research/pickawood.md): their hardware (standard Blum), materials, and which products come in budget, non-solid-wood materials.

## Ideas for later

Highboards, chests of drawers, nightstands and shoe cabinets as presets, several drawers in one tall bay, free per-row heights, units wider than one sheet (modules), a visible plywood edge on Dekor, a real 3D view (three.js), machine-native CNC formats (Homag MPR, Biesse CIX, SCM XXL), a cable cut-out in TV-unit backs, and an admin view of orders.
