/*
 * Mjera — business configuration.
 * Mjera makes made-to-measure furniture: lowboards, sideboards, shelves, wall boards
 * and wardrobes, in board materials only (see docs/research/pickawood.md).
 * All prices are PLACEHOLDERS in EUR incl. 21% VAT logic below.
 * Calibrate them against real quotes from your board supplier / CNC shop.
 */
window.MJERA = window.MJERA || {};

MJERA.config = {
  brand: 'Mjera',
  contactEmail: 'orders@mjera.me',      // TODO: real inbox
  whatsapp: '38200000000',              // TODO: real number, digits only, with country code
  checkoutUrl: null,                    // TODO: Stripe Payment Link for the file package. null = demo mode

  // Product range. Each product reuses the same construction engine with its own limits and defaults.
  // bay: [widest, narrowest] target bay width in mm for the Density slider.
  products: [
    {
      id: 'lowboard', name: 'Lowboard', title: 'Lowboards & TV units',
      desc: 'Low and long. For the TV, records, or under a window.',
      limits: { width: { min: 80, max: 240 }, height: { min: 35, max: 65 }, depths: [32, 40, 48], rowHeight: { min: 180, max: 420 }, bay: [900, 350], maxSpan: 900 },
      bases: ['legs', 'plinth', 'none'],
      defaults: { style: 'raster', width: 180, height: 45, depth: 40, rows: 1, density: 55, base: 'legs', back: true, doors: ['0-0'], drawers: ['0-2'] },
      show: { material: 'mel', color: 'oak' }
    },
    {
      id: 'sideboard', name: 'Sideboard', title: 'Sideboards',
      desc: 'Closed storage at hip height, with doors and drawers.',
      limits: { width: { min: 80, max: 240 }, height: { min: 65, max: 110 }, depths: [40, 48], rowHeight: { min: 200, max: 450 }, bay: [900, 350], maxSpan: 900 },
      bases: ['plinth', 'legs', 'none'],
      defaults: { style: 'raster', width: 160, height: 80, depth: 40, rows: 2, density: 55, base: 'plinth', back: true, doors: ['0-0', '0-1', '0-2'], drawers: ['1-0', '1-1', '1-2'] },
      show: { material: 'mdf', color: 'olive' }
    },
    {
      id: 'shelf', name: 'Shelf', title: 'Shelves & bookcases',
      desc: 'Open shelving in four patterns, up to ceiling height.',
      limits: { width: { min: 40, max: 240 }, height: { min: 30, max: 240 }, depths: [24, 32, 40], rowHeight: { min: 180, max: 450 }, bay: [750, 280], maxSpan: 800 },
      bases: ['plinth', 'legs', 'none'],
      defaults: { style: 'raster', width: 160, height: 120, depth: 32, rows: 3, density: 45, base: 'plinth', back: true, doors: ['0-0', '0-3'], drawers: [] },
      show: { material: 'ply', color: 'natural' }
    },
    {
      id: 'wallboard', name: 'Wall board', title: 'Wall boards',
      desc: 'Hangs on the wall and keeps the floor free.',
      wall: true, forceBack: true,
      limits: { width: { min: 60, max: 240 }, height: { min: 22, max: 90 }, depths: [20, 24, 32], rowHeight: { min: 180, max: 420 }, bay: [900, 300], maxSpan: 800 },
      bases: ['none'],
      defaults: { style: 'raster', width: 160, height: 40, depth: 24, rows: 1, density: 50, base: 'none', back: true, doors: ['0-1'], drawers: [] },
      show: { material: 'mdf', color: 'adria' }
    },
    {
      id: 'wardrobe', name: 'Wardrobe', title: 'Wardrobes',
      desc: 'Hanging rail, top shelf, doors and drawers.',
      layout: 'wardrobe', forceBack: true, styles: ['raster'],
      limits: { width: { min: 50, max: 240 }, height: { min: 180, max: 240 }, depths: [45, 60], bay: [1000, 450], maxSpan: 1000 },
      bases: ['plinth', 'none'],
      defaults: { style: 'raster', width: 150, height: 220, depth: 60, rows: 3, density: 50, base: 'plinth', back: true, doors: ['1-0', '1-1', '2-0', '2-1'], drawers: ['0-0', '0-1'] },
      show: { material: 'mel', color: 'cashmere' }
    }
  ],

  build: {
    t: 18,            // carcass board thickness (mm)
    kerf: 4,          // saw kerf (mm)
    trim: 10,         // edge trim on each sheet side (mm)
    doorGap: 2,       // gap around inset doors and drawer fronts (mm)
    doorPairOver: 600, // bays wider than this get a pair of doors (mm)
    wallFixOver: 600, // standing units taller than this get anti-tip wall brackets (mm)
    plinthHeight: 80, // mm
    legHeight: 100,   // mm
    connectorInset: 40, // mm from front/back edge for dowels
    // Drawers: side-mounted full-extension ball-bearing runners (12.7 mm each side, rounded to 13)
    runnerGap: 13,
    runnerLengths: [500, 450, 400, 350, 300, 250],
    drawer: { maxHeight: 400, minWidth: 250, maxWidth: 1000, boxMax: 200, lift: 15 },
    // Wardrobe rows (clear heights, mm)
    wardrobe: { lowerRow: 220, topMin: 300, hangMin: 900, hangMax: 1500 }
  },

  styles: [
    { id: 'raster',  name: 'Raster',  desc: 'Calm, even grid. Every column lines up.' },
    { id: 'brick',   name: 'Brick',   desc: 'Rows offset by half a bay, like laid brick.' },
    { id: 'cascade', name: 'Cascade', desc: 'Bays grow from narrow to wide, row by row.' },
    { id: 'mosaic',  name: 'Mosaic',  desc: 'Irregular rhythm. Shuffle until it feels right.' }
  ],

  // Board materials only. Dekor is the entry material; the site does not advertise it as the cheap option.
  materials: [
    {
      id: 'mel', name: 'Dekor (melamine board)', short: 'Dekor',
      desc: '18 mm melamine-faced board, 1 mm ABS edging on visible edges. Hard-wearing and easy to clean.',
      sheet: [2800, 2070], pricePerSheet: 52, grain: false,
      edgeBanding: true, edgePerM: 1.4, finishPerM2: 0,
      back: { name: 'HDF 8 mm', t: 8, sheet: [2800, 2070], pricePerSheet: 28 },
      // Kronospan decors picked from the supplier import (data/suppliers/dekoriva.json): the current, calm part of
      // the range. hex is the average of the maker's swatch photo. code = decor + texture, as the workshop orders it.
      // Stock and price at Dekoriva are not confirmed yet.
      // image = the maker's own decor image (assets/decors, see the README there); span below is the area it covers.
      // wood = fallback recipe for js/decor.js if the image is missing, written after the maker's swatch: dark/light tones, band [bands per metre, contrast],
      // fine [lines per metre, contrast], arch (how much the rings open into arches), stripe (walnut ribbon), pore, cracks, knots.
      maker: 'Kronospan', imageSpan: [1.2, 1.8],   // metres across the grain, along it
      colors: [
        { id: 'white', name: 'Front White', hex: '#eff0ea', code: 'K101 PE' },
        { id: 'cashmere', name: 'Cashmere', hex: '#cac3bb', code: 'K5981 BS' },
        { id: 'macadamia', name: 'Macadamia', hex: '#d0c5b1', code: 'K681 PD' },
        { id: 'clay', name: 'Clay Grey', hex: '#a19184', code: 'K096 SU' },
        { id: 'sage', name: 'Smoke Green', hex: '#6a7765', code: 'K521 SU' },
        { id: 'dusk', name: 'Dusk Blue', hex: '#718e8c', code: 'K097 SU' },
        { id: 'sahara', name: 'Deep Sahara', hex: '#a76b51', code: 'K514 SU' },
        { id: 'anthracite', name: 'Anthracite', hex: '#393d3c', code: 'K164 PE' },
        { id: 'black', name: 'Black', hex: '#121816', code: 'K190 PE' },
        { id: 'oak-white', name: 'White Coastland Oak', hex: '#e3d9c9', code: 'K080 PW', grain: true,
          image: 'assets/decors/K080.jpg',
          wood: { seed: 3, dark: '#cfc4b2', light: '#f1eadd', band: [6, 0.8], fine: [170, 0.4], arch: 0.4, pore: 0.3, knots: 9, knotAlpha: 0.3, knotSize: 1.3, cracks: 6, mark: '#8a8073' } },
        { id: 'oak-silk', name: 'Silk Primavera Oak', hex: '#c7ac8f', code: 'K694 PV', grain: true,
          image: 'assets/decors/K694.jpg',
          wood: { seed: 8, dark: '#ae9373', light: '#dac2a6', band: [7, 0.4], fine: [230, 0.55], arch: 0.2, pore: 0.5 } },
        { id: 'oak', name: 'Gold Craft Oak', hex: '#c39973', code: 'K003 PW', grain: true,
          image: 'assets/decors/K003.jpg',
          wood: { seed: 21, dark: '#a67c56', light: '#dcb68f', band: [6, 0.6], fine: [170, 0.45], arch: 0.7, pore: 0.35, cracks: 26, knots: 8, knotAlpha: 0.6, mark: '#4a2f1c' } },
        { id: 'oak-coast', name: 'Coast Evoke Oak', hex: '#b08e68', code: 'K365 PW', grain: true,
          image: 'assets/decors/K365.jpg',
          wood: { seed: 34, dark: '#876741', light: '#d4b187', band: [7, 1.0], fine: [190, 0.5], arch: 0.25, pore: 0.45, cracks: 12, knots: 14, knotAlpha: 0.95, mark: '#120c07' } },
        { id: 'walnut', name: 'Tobacco Franklin Walnut', hex: '#604530', code: 'K547 RW', grain: true,
          image: 'assets/decors/K547.jpg',
          wood: { seed: 55, dark: '#48301f', light: '#7c5a3d', band: [4, 0.35], fine: [210, 0.4], arch: 0.08, stripe: [72, 0.8], pore: 0.4 } }
      ]
    },
    {
      id: 'ply', name: 'Multiplex (birch plywood)', short: 'Multiplex',
      desc: '18 mm birch plywood, layered edge left visible, matte lacquer.',
      sheet: [2500, 1250], pricePerSheet: 118, grain: true,
      edgeBanding: false, finishPerM2: 9,
      back: { name: 'Birch plywood 9 mm', t: 9, sheet: [2500, 1250], pricePerSheet: 62 },
      colors: [
        { id: 'natural', name: 'Natural birch', hex: '#e6cfa6', edge: '#d6b886' },
        { id: 'white',   name: 'White laminate', hex: '#f1efe9', edge: '#d9c09a' },
        { id: 'graphite',name: 'Graphite laminate', hex: '#3b3d40', edge: '#cdb08a' }
      ]
    },
    {
      id: 'mdf', name: 'Lacquered MDF', short: 'MDF',
      desc: '18 mm MDF, spray-lacquered all round. Seamless colour.',
      sheet: [2800, 2070], pricePerSheet: 64, grain: false,
      edgeBanding: false, finishPerM2: 26,
      back: { name: 'MDF 8 mm', t: 8, sheet: [2800, 2070], pricePerSheet: 32 },
      colors: [
        { id: 'chalk',  name: 'Chalk white', hex: '#f3f1ec' },
        { id: 'sand',   name: 'Sand',        hex: '#d9c7a8' },
        { id: 'olive',  name: 'Olive',       hex: '#7b7d5a' },
        { id: 'adria',  name: 'Adriatic blue', hex: '#2f5d7c' },
        { id: 'terra',  name: 'Terracotta',  hex: '#b7634a' },
        { id: 'ink',    name: 'Ink',         hex: '#24262a' }
      ]
    }
  ],

  pricing: {
    exportPackage: 0,        // flat price for the DIY file package (EUR). 0 = free (test phase); normal price was 29
    cutPerMeter: 0.9,        // panel saw / CNC cutting
    drillPerHole: 0.12,
    handlingPerPart: 1.2,    // labelling, sorting
    qcBase: 15, qcPerPart: 0.6,
    hardware: {
      cam: 0.35,             // Minifix cam + bolt + cap
      dowel: 0.03,
      backScrew: 0.03,
      hinge: 4.2,            // clip-on soft-close cup hinge incl. plate
      pushLatch: 3.5,
      runner: 9,             // pair of full-extension ball-bearing runners, push-to-open
      frontScrew: 0.05,
      rail: 6,               // wardrobe rail cut to length + 2 supports
      hanger: 7,             // concealed cabinet hanger + share of wall rail
      leg: 6,
      bracket: 0.4,
      wallFix: 1.5           // L-bracket + screws + plug, per bracket
    },
    drawerAssembly: 5,       // gluing and squaring one drawer box
    preinstallPerFitting: 0.12, // fitting dowels, bolts, cams, hinges before shipping
    margin: 1.3,             // workshop margin on cost
    vat: 0.21,               // Montenegro standard VAT
    assembly: { base: 35, perPart: 1.8 },
    delivery: [
      { id: 'pg',    name: 'Podgorica',                                  price: 25 },
      { id: 'cent',  name: 'Nikšić · Danilovgrad · Cetinje',             price: 45 },
      { id: 'coast', name: 'Coast (Bar → Herceg Novi, Ulcinj)',           price: 55 },
      { id: 'north', name: 'North (Kolašin, Bijelo Polje, Žabljak…)',     price: 70 },
      { id: 'pickup',name: 'Workshop pickup',                            price: 0 }
    ]
  }
};
