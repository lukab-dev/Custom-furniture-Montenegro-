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

**One material: Dekor** (18 mm melamine-faced board with matching edging). It arrives finished. Nothing is painted, lacquered or oiled, so raw boards that need a finish (birch plywood, MDF) are not offered and there is no finishing cost in the price. The colours are 14 Kronospan decors chosen from the supplier import (9 plain colours, 4 oaks, 1 walnut), each with its decor code in `js/config.js`; the code is shown under the swatches and printed in the order summary, cut list and manual. Old share links that used plywood or MDF open in Dekor.

## How it works

1. **Design** — pick a product and set width, height, depth, rows and density. Tap a compartment to cycle its front: open → door → drawer. Choose material, colour and base.
2. **Cut files (flat price)** — download a ZIP with the cut list, drilling map, nested sheet layouts, hardware list, assembly manual and part labels.
3. **Made for you** — order through us: we buy the boards, CNC cut and drill them, check every part, then deliver and (optionally) assemble. The price updates live.

It's a static site with no build step. Open `index.html` through any static server:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

It deploys as-is to GitHub Pages, Netlify, Cloudflare Pages and similar hosts.

## Design

One neutral palette with a single orange accent, Inter Tight for headings and Inter for text. Surfaces are separated by space and tone instead of borders. Furniture is drawn in one-point perspective from eye height, so low pieces show their top, with wood grain on the oak and walnut decors and a soft floor shadow. All tokens (colours, radii, type) are at the top of `css/styles.css`. Motion is limited to fade-ins and a cross-fade when switching product, and is switched off for visitors who ask for reduced motion.

## 3D view

The hero, the range tiles and the designer are rendered in real time with [three.js](https://threejs.org) (`js/view3d.js`). Each board of the design becomes a box with its own material: wood grain that follows the board's long axis, layered edges on plywood, a studio light environment and one soft shadow-casting light. Doors swing and drawers slide with the "open" button, parts drop into place when the product changes, and you can drag to look around.

- **No build step.** three.js r187 plus OrbitControls and RoomEnvironment is checked in as one file, `vendor/three.bundle.min.js` (564 KB, about 145 KB gzipped). To rebuild it: `npm i esbuild three`, write an entry file that re-exports the names `js/view3d.js` uses, then `esbuild entry.js --bundle --minify --format=esm`.
- **Fallback.** Without WebGL 2, or when the page is opened from `file://`, the site uses the SVG drawings from `js/preview.js`. The cube button in the designer switches between 3D and the flat front view, which keeps the drag-to-resize handles.
- **Wood decors use Kronospan's own images** (`assets/decors/`), mirrored where a board is longer than the image. Permission was requested through the supplier and is not yet confirmed; `assets/decors/README.md` says how to switch back to the textures drawn by `js/decor.js`.
- **Not yet:** ambient occlusion and real fittings (hinges, runners).

## Languages

The site has two languages, switched with **EN | NAŠ** in the header:

- **EN:** English.
- **NAŠ ("Naš jezik"):** the local language, in Latin script and ijekavian, with wording common in Montenegro. It is deliberately not labelled with a national name. The page's `lang` attribute uses the neutral umbrella code `hbs-Latn`.

Browsers set to a regional language (sr, hr, bs, cnr, sh) open in NAŠ automatically; everyone else gets English. The choice is remembered, and `?lang=nas` or `?lang=en` forces one. All translations live in `js/i18n.js`. The site, order message, cut-file package (CSV headers, README), assembly manual and labels all follow the selected language. Any missing translation falls back to English.

## Project layout

| File | What it does |
|---|---|
| `js/i18n.js` | Translations (English → Naš jezik) and the language switch. |
| `js/config.js` | **Business settings**: the product range (limits and defaults per product), materials, sheet sizes, colours, every price, delivery zones, contact details. Start here. |
| `js/layout.js` | Turns the design into rows, compartments and fronts (pattern algorithms and wardrobe row heights live here). |
| `js/cutlist.js` | Panels, edge banding, drilling coordinates and hardware. |
| `js/nesting.js` | Packs panels onto stock sheets (guillotine shelf packing, kerf + trim aware, respects grain). |
| `js/pricing.js` | Price estimate: sheets, finish, cutting, drilling, hardware, QC, margin and VAT. |
| `js/preview.js` | SVG renderers: flat front view (2D mode, manual, fallback) and sheet layouts. |
| `js/decor.js` | Draws the wood decors from recipes in `config.js` (tones, plank bands, grain arches, pores, cracks, knots, walnut stripes). Used by the 3D view and the colour buttons. |
| `js/view3d.js` | Real-time 3D view (three.js): geometry, materials, lighting, door/drawer animation, tile stills. |
| `js/export.js` | Builds the cut-file package (CSV/SVG/JSON in a ZIP). |
| `js/cnc.js` | Workshop machine files: Code 128 barcodes for the labels, one DXF per part for the nesting CNC and one TpaCAD (`.tcn`) drilling program per part for the Vitap. |
| `js/app.js` | UI, state, shareable links (`#d=…`), order and export dialogs. |

## Construction model

This follows the same principle as Tylko's system: full-width shelves, short verticals per row, built face-down row by row and labelled parts. It uses standard hardware that any local CNC/panel shop can drill.

- **Horizontals:** bottom, shelves and top run the full width in one piece. The longest part is the width, so units can be up to ceiling height.
- **Verticals per row:** two end panels plus the dividers, standing between two shelves. End panels use 2 × Ø8 dowels and a Minifix 15 cam lock per joint (cam on the inside face, bolt in the shelf). Dividers use dowels only and are held captive between the locked shelves.
- **Back:** an overlay back screwed to every shelf and panel through pre-drilled holes. It's split on a shelf line when taller than a sheet. Without backs, every row gets an end brace on each side to stop racking.
- **Doors:** inset, with 35 mm clip-on cup hinges and push-to-open latches. One door is hinged on the left wall of its bay. Bays wider than 60 cm get a pair; the right leaf's hinges sit 16 mm higher so plates on both faces of a divider never meet.
- **Grain:** upright on every front (doors and drawer fronts) and on ends and dividers; along the length on tops, shelves and plinths. The 3D view and the cut list use the same directions, except the back panel: it is drawn upright but cut with its length across the unit, which only shows on plywood.
- **Drawers:** an inset front screwed to a glued box (two sides, box front and back, thin bottom screwed on from below) on side-mounted full-extension runners. Box width is the bay minus 26 mm. Drawers are offered where a runner fits (32 cm depth and up) and the bay is at most 40 cm high.
- **Wardrobes:** low 22 cm rows at the bottom, one tall hanging row (up to 150 cm, less in plywood so its back piece fits the sheet) with a rail in every bay, and a top row that takes the rest.
- **Base and wall fixing:** plinth (glued frame with angle brackets), steel legs, or none. Standing units taller than 60 cm get wall L-brackets on top of the top shelf (2, or 3 over 160 cm). Wall boards hang on concealed cabinet hangers and a wall rail.
- **Packages:** #1 shelves, #2 ends & dividers, #3 back, #4 doors & drawers, #5 base, #6 hardware.
- **Labels:** each part gets a sticker with its ID, package, ▼ FRONT edge and ◀ LEFT/BOTTOM end (`labels.html`).
- **Manual:** each design generates its own step-by-step manual (`assembly-manual.html`). It covers the bottom, then for every row the ends and dividers, the next shelf and the cams, followed by the back, the base, standing it up and wall fixing, then the doors. Drawings show the shelf as you see it while building: face-down, bottom towards the wall.

## Workshop machines

The workshop cuts on a Poyraz Makina Vigor nesting CNC (Turkish, flat table, usually with a CNI NC500 control) and drills on a Vitap point-to-point machine, which runs TpaCAD.

1. **Cut:** the nesting CNC cuts the parts from the `vigor/` folder of the ZIP: one DXF per part, named like its label (best guess, see below).
2. **Edge:** the edge bander does the banded edges listed in `cutlist.csv`, before drilling.
3. **Label:** a label is stuck on each part as it comes off the table. The label has a Code 128 barcode, and the barcode text is the program name, e.g. `MJ-1429FD-H2`.
4. **Drill:** at the Vitap the operator scans the barcode, the machine opens `MJ-1429FD-H2.tcn` from the program folder, and the part is drilled. The `vitap/` folder in the cut-file ZIP has one program for every part that has holes. Copy it to the machine.

About the DXF files for the Vigor (`js/cnc.js`):

- The guys call its files "PCNI"/"PNCI". The closest real format is `.pnc`, which is a Cabinet Vision database that outside programs can't write. DXF is what almost every nesting program and CNC control imports, so that is our best guess.
- Each DXF is the top view of one part (R12, mm): X along the length (the grain), Y from the reference edge. Layer `CUT_T18` (or `CUT_T8` for backs) is the outline. Layers `DRILL_D8_Z12` etc. hold the vertical holes that can be drilled from the top: face 1 holes plus all through holes.
- The nesting software places the parts on the sheet itself. `sheets.svg` uses a 4 mm saw kerf, which is too tight for a router bit.
- **Start simple:** cut only on the Vigor (switch the `DRILL_` layers off) and drill everything on the Vitap. If the Vigor later drills the top-face holes while cutting, the Vitap programs need those holes removed so they aren't drilled twice.

About the `.tcn` programs (`js/cnc.js`):

- They follow the TpaCAD interface spec (Format4/TPA, rev. 2016). The origin is the front-left-bottom corner, X runs along the length, Y from the front edge, and Z up through the board. Face holes go on faces 1 and 2, edge holes on faces 6 (end 0) and 4 (end 1). The face is chosen so that the holes keep their real handedness.
- Holes are programmed **by diameter** (`#1002`), not by tool number, so the machine picks its own drill from its tool table. No speeds are set, so the tool defaults apply. Through holes go 1 mm past the board.
- Countersinks on back screws are not programmed.
- The barcode text comes from the design code, so two identical designs get the same names. Once real orders exist, switch to an order number.

## Before going live

- [ ] **Vitap test part:** open one `.tcn` in TpaCAD at the workshop and drill one shelf and one end panel. Check: the file opens (header line `TPA\ALBATROS\EDICAD\01.00`), faces 1/2/4/6 land where expected, every diameter (3, 4, 4.5, 5, 8, 15, 35) has a tool, and the barcode reader opens the program by name. Ask which program folder the barcode lookup uses.
- [ ] **Vigor test part:** import one DXF into the Vigor's software and check that it opens in mm, the outline is recognised as a cut, and the part comes out at the right size.
- [ ] **Nesting CNC file format:** get one sample file the Vigor machine runs (the guys call it "PCNI", probably the CNI control's own program format), the control model shown on its screen (e.g. NC500), and the software they draw or nest in. Then the ZIP can include nesting files too. Until then it gets `sheets.svg` and `cutlist.csv`.
- [ ] Check that the label printer prints the barcodes sharply (module ≈ 0.32 mm, so 300 dpi or better).

- [ ] **Get the yes for using Kronospan's decor images** in writing (email is enough) and keep it. Until then they are on the site at your own risk.
- [ ] **Confirm the 14 Dekor decors with Dekoriva** (stock, price, texture). The import lists the makers' full ranges, not what Dekoriva carries, and has no prices yet. Swap any decor they do not stock in `js/config.js`.
- [ ] **Calibrate every price in `js/config.js`** against real supplier and CNC quotes. The current numbers are placeholders.
- [ ] Set `contactEmail`, `whatsapp` and the domain.
- [ ] The file package is **free during the test phase** (`exportPackage: 0`). To charge again, set a price (e.g. 29).
- [ ] Connect payment for the file package: set `checkoutUrl` to a Stripe Payment Link (or similar). Until then the export runs in demo mode and is free.
- [ ] To make the export truly paid, move file generation server-side, or deliver the ZIP from the payment success page. Client-side code can always be bypassed.
- [ ] Replace the mailto/WhatsApp order hand-off with a form backend (e.g. Formspree, a Cloudflare Worker, or a small API) that stores orders.
- [ ] Have your workshop verify a cut list and drilling map on a test build, including the Minifix distance (34 mm) and the hinge plate set-back for your hinge brand.
- [ ] **Drawers are new and untested in a real build.** Check the box width (bay − 26 mm) and runner lengths against the runners you buy. Runner screw holes are not pre-drilled; decide whether to add them once the runner brand is fixed. Blum TANDEM undermount runners would need different box dimensions.
- [ ] **Wall boards:** confirm the hanger type, its load rating and whether an 8 mm back is enough for the widest unit.
- [ ] **Wardrobes:** confirm that a hanging row built from separate end panels is stiff enough at 150 cm, and the rail support position.
- [ ] Have a native speaker proofread `js/i18n.js`.

## Research

- [Pickawood](docs/research/pickawood.md): their hardware (standard Blum), materials, and which products come in budget, non-solid-wood materials.

## Ideas for later

Highboards, chests of drawers, nightstands and shoe cabinets as presets, several drawers in one tall bay, free per-row heights, units wider than one sheet (modules), a visible plywood edge on Dekor, a real 3D view (three.js), DXF export for CNC, and an admin view of orders.
