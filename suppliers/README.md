# Supplier data

Keeps Mjera's own copy of what the suppliers sell and what it costs, as plain JSON next to the site.
The engine does not read it yet; `data/suppliers/prices.json` is shaped so it can later replace the
placeholder numbers in `js/config.js`.

| Supplier | What we buy | How the data gets here |
|---|---|---|
| **Okov** (okov.me) | Hardware: hinges, runners, handles, lifts, sliding systems, legs, connectors, LED, edge banding, screws | Read from their web shop automatically |
| **Dekoriva Co** (dekoriva.me) | Boards: melamine, MDF, HDF, plywood, worktops | Typed in from their quote (`dekoriva/pricelist.csv`); their site publishes no products or prices |

## The files ("the API")

Static JSON, served with the site (e.g. `https://<site>/data/suppliers/okov.json`) and readable with `fetch`.

| File | Content |
|---|---|
| `data/suppliers/index.json` | When each supplier was last synced, and counts. |
| `data/suppliers/okov.json` | Every product in the watched Okov categories. |
| `data/suppliers/dekoriva.json` | The Dekoriva price list, with price per sheet and per m². |
| `data/suppliers/prices.json` | Only the items the engine prices with, resolved through `mapping.json`. |
| `data/suppliers/changes.json` | Log of the last 60 syncs that changed something: new, removed, price and stock changes. |

An Okov product:

```json
{ "sku": "PK-0-H45-500", "id": 1234, "name": "Telesk. klizač fioke Prestige 45x500mm GTV", "brand": "GTV",
  "price": 5.5, "oldPrice": null, "tags": [], "available": true, "availability": "dostupno",
  "url": "https://www.okov.me/mn/proizvodi/…", "image": "https://www.okov.me/img/products/….jpg",
  "category": "klizaci", "categories": ["klizaci"],
  "details": { "unit": "par", "ean": "5908231306326", "mpn": "PK-0-H45-500", "description": "…", "weightKg": 1.26,
               "specs": { "Završna obrada": "galvanizovana", "Dužina klizača": "500 mm", "Max nosivost": "35 kg" },
               "fetchedAt": "…" } }
```

- `price` is the public web-shop price in EUR per unit of sale. Okov does not say so on the page, but as a
  consumer shop the price is assumed to include 21% VAT. Any trade discount you have is not reflected.
- `oldPrice` and `tags` are set while an item is on sale or in the outlet.
- `details` (unit of sale, EAN, finish/colour and other specs) needs one extra request per product, so it is
  filled in gradually: 120 products per run, mapped items first. Until then it is missing.

## Running it

Node 20 or newer, no install step.

```bash
node suppliers/sync.mjs
```

```bash
node suppliers/sync.mjs okov --only=klizaci,sarke-za-namjestaj --details=0
```

```bash
node suppliers/sync.mjs dekoriva
```

```bash
node --test suppliers/test/*.test.mjs
```

A full Okov run takes roughly 20–40 minutes: their `robots.txt` asks for 10 seconds between requests and the
sync keeps to that. `.github/workflows/supplier-sync.yml` runs it every Monday and Thursday night and commits
the result; it can also be started by hand from the Actions tab.

If a category fails or comes back short, its last good data is kept and a line is added to `warnings` in
`okov.json`, so one bad page never wipes prices.

## Okov: what is watched

`okov.config.json` lists the category paths (the part of the URL after `/mn/`). Add or remove lines to change
the scope. Okov's whole shop is about 46,000 products, mostly tools and garden; only these categories are read.

## Dekoriva: the price list

Open `dekoriva/pricelist.csv` in Excel/Numbers/LibreOffice, one row per decor + thickness + sheet size.
Comma- or semicolon-separated both work (whichever the header row uses), as do `12,50` and `12.50`.

| Column | Meaning |
|---|---|
| `code` | Manufacturer decor code, e.g. the Egger or Kronospan number. Required. |
| `manufacturer`, `name`, `texture` | As on the quote. |
| `type` | `melamine`, `mdf`, `hdf`, `plywood`, `hpl`, `worktop`, `osb`, `edge` or `other`. Required. |
| `thickness_mm`, `length_mm`, `width_mm` | Board size. |
| `price_eur`, `price_unit` | Price and what it is for: `sheet` (default), `m2`, `m` (edge banding) or `piece`. |
| `vat_included` | `yes` / `no`. |
| `hex` | Colour for the configurator swatch, e.g. `#c9a679`. |
| `grain` | `yes` if the decor has a direction (wood look). |
| `in_stock` | `yes` / `no`, empty if unknown. |
| `engine_material`, `engine_color` | The material and colour id in `js/config.js` this row stands for (e.g. `mel`, `oak`). |
| `note`, `updated` | Free text; date of the quote. |

Each row gets an id like `H1180|ST37|18|2800X2070` (code, texture, thickness, size). That id is what
`mapping.json` refers to.

## Mapping to the engine

`mapping.json` says which supplier item stands behind each price key in `js/config.js`
(`hardware.hinge`, `hardware.runner`, `boards.mel`, …). Put the Okov `sku` or the Dekoriva `id` there and
run `node suppliers/sync.mjs prices`. `prices.json` then lists the current price per engine unit, plus
`unmapped` (keys with no item yet) and `problems` (mapped item gone or out of stock).

`per` divides a pack price: a bag of 100 dowels mapped to `dowel` gets `"per": 100`.

## What is known about Dekoriva's range (checked 29 Nov 2026)

- Their site currently names **Kaindl** and **Falco** as board brands; a 2020 investment-agency brochure also lists
  them as importer for **Kronospan**. Egger appears only in leftover page text and is not confirmed.
- They publish no decor list, stock or prices anywhere. `pricelist.csv` is therefore pre-filled with the makers'
  own current 18 mm melamine ranges (88 Falco, 180 Kronospan decor/texture rows) with code, name, texture, grain and
  a swatch colour, and with `price_eur` and `in_stock` empty. Delete the rows Dekoriva does not carry and add prices
  from their quote.
- **Kaindl is not included.** Kaindl's legal notice forbids storing its catalogue in a database without consent.
  Ask Dekoriva for their Kaindl list and add those rows by hand.
- Format and thickness come from the makers: both list 2800 × 2070 mm with 18 mm as the stock thickness
  (Falco also 5605 × 2070; Kronospan 8–38 mm on request). Kronospan codes are written as on kronospan.com
  (`K190 PE`, not `0190 PE`).
- `hex` is the average colour of the maker's swatch photo: good enough for a configurator swatch, not for
  colour matching.

Reference only, **not Dekoriva's prices**: another Podgorica supplier (kips.me, prices incl. VAT, same date) lists
18 mm Kronospan white melamine at 14.39–15.15 €/m² (about 83–88 € per 2800 × 2070 sheet), wood decors mostly
18.65–25.45 €/m², Kaindl decors 17.39–22.95 €/m², white 3 mm HDF backing 26.89 € per sheet and 18 mm birch
plywood 2500 × 1250 at 104.15 € per sheet. The placeholders in `js/config.js` (52 € melamine sheet, 28 € back)
are well below that.
