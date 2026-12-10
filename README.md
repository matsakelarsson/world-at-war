# World at War

An interactive map of the world's wars from 3000 BCE to today. Move through
the years to watch borders change, open a war to follow it step by step,
pick a country to read all of its wars in order, or pick a commander, such as
Alexander the Great or Napoleon, to follow their campaigns and journeys across
wars.

Live site: https://matsakelarsson.github.io/world-at-war/

It grew out of [Sweden at War](https://matsakelarsson.github.io/sweden-at-war/),
whose 67 steps are included here as the Sweden view (`#/country/se`).

## How it works

- **Static site.** Vanilla JavaScript, canvas and SVG, no framework. The only
  runtime dependency is `topojson-client`, vendored in `site/vendor/`.
- **A globe.** The map is a globe you can turn and zoom (`site/globe.js`).
  The site tells it who owns each atom and which polities are in focus; the
  globe works out the fills, the borders between owners and each owner's
  shape itself. It can run under Node, so its tests need no browser.
  Borders cover the whole world: hand-curated for Europe, the Near East, Iran,
  Arabia, Central Asia, South Asia, China, Mongolia, the Kazakh steppe,
  Siberia, Korea, Japan, Southeast Asia, Africa, North America and the
  Caribbean, drafted from historical-basemaps elsewhere. Wars and capitals cover the same regions so far;
  [ROADMAP.md](ROADMAP.md) has the plan for the rest of the world.
- **Atoms.** The map is built from all of Natural Earth's admin-1 regions
  (provinces, states, counties), cut further where history needs finer lines
  (`content/borders/splits/`). Atoms in Europe and around it keep the most
  detail; the rest of the world is simplified more. Each atom is
  filled with the colour of its owner on the chosen date, and borders are drawn
  only where neighbouring atoms have different owners.
- **Borders over time.** Drafted keyframes from
  [historical-basemaps](https://github.com/aourednik/historical-basemaps), then
  corrected by hand, plus dated events (treaties, annexations) in
  `content/borders/events/`.
- **The map at a date.** Who owns each atom on a date comes from the border
  timeline (`site/border-timeline.js`), which the build, the tools and the
  site share. Everything else the map shows for that date (capitals, polity
  names, heat marks and migrations under way, treaty lines, dated labels,
  lakes, canals and marshes) is worked out from it in one place
  (`site/map-at-date.js`), so a date always looks the same however the reader
  got there.
- **The year control.** A dial turns through the years one at a time (drag,
  flick, swipe sideways or the arrow keys; `site/year-dial.js`), above a long
  slider for big jumps whose scale gives recent centuries more room
  (`site/year-scale.js`). Both run from the first border date to the end year
  set in `site/index.html` (`data-end` on the timeline) and move together
  with ‹ ›, which step through the dates the borders change. The dial keeps
  later years on its right in every writing direction.
  Dates come from one module, `site/dates.js`; a year before 1 shows as
  "480 BCE".
- **Wars.** One YAML file per war in `content/wars/`, with steps, markers,
  arrows and shaded areas, all in longitude and latitude. The country filter
  groups countries by world region (UN M49). Commanders, one file each in
  `content/commanders/`, gather the steps tagged with them from every war,
  and their trips (`site/lenses.js`), whose journeys are smoothed and checked
  against the land by `tools/journey.mjs`. The inks, marker kinds and area
  styles a war can use are listed once, in `site/lists.js`: the build accepts
  only those, and a test checks that the style sheet and every language have
  each of them. A step without a `view` is fitted by `tools/step-view.mjs`.
- **Loaded when needed.** A first visit loads the map, the polities, the dates
  of all border changes and a short catalogue of wars (names, dates,
  countries). Everything else comes in pieces as the reader needs it: a war's
  steps when it is opened (`data/wars/`), war summaries and step titles
  (`data/catalogue/`), border changes and their notes (`data/borders/`), and
  a commander's summary and trips (`data/commanders/`).
  These come in files by date: one per century, and a busy century is cut
  into smaller files (`site/buckets.js`). French and Swedish visitors load
  translated copies of the same files. The build fails if a first visit would
  load more than 1.2 MB gzip (see [ROADMAP.md](ROADMAP.md)), or if
  `index.html` does not preload exactly the data a first visit fetches at
  once (`site/lists.js`).

See [CONTENT_GUIDE.md](CONTENT_GUIDE.md) for the data formats and how to write
a war.

## What the map shows

The same rules apply to every border and every war:

- **Recognised borders on the base map.** The coloured map shows the borders
  states recognised at the time, by treaty or in practice. Military
  occupations, breakaway regions and front lines are drawn as shaded areas in
  a war's steps, not on the base map. So Crimea after 2014, the occupied parts
  of Ukraine, Abkhazia, South Ossetia, Transnistria and Karabakh stay with the
  state they are recognised as part of. The few exceptions, where an occupation
  lasted long enough to be the map of its time, are listed under
  [Borders](CONTENT_GUIDE.md#borders) in the content guide.
- **No borders before they existed.** A state is filled only where it held
  land (its towns, missions and forts), or up to a line it agreed with
  another state. A one-sided claim is not enough. Peoples without a state,
  such as the Native nations of North America or the Mapuche, are drawn as
  soft heat marks in their own colours, not as states with hard borders. Lines
  that only colonial powers agreed, over land neither held, are drawn dashed;
  in Africa a colony's fill grows from its coast and posts as it took the
  land. See [What counts as a border](CONTENT_GUIDE.md#what-counts-as-a-border).
  All regions follow this rule.
- **Neutral wording.** Wars are described plainly, giving every side its due,
  without national framing. The stories migrated from Sweden at War are told
  from Sweden's side and say so.
- **Sourced.** Every war lists sources a reader can open. Where sources
  disagree on a date or number, the text says so.
- **Approximate.** Modern regions are used as building blocks, so lines that
  cut across today's regions are simplified unless a split has been added.

A correction that applies these rules is welcome as an issue. A case for
changing a rule itself belongs in
[Discussions](https://github.com/matsakelarsson/world-at-war/discussions),
because it changes the map everywhere.

## Corrections and contributions

Found a wrong border, date or fact? Open a
[correction](https://github.com/matsakelarsson/world-at-war/issues/new/choose)
with a source. To change the content yourself, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Working on it

Needs Node 22 or newer.

```sh
npm install
npm run dev        # reuse validated data and preview site/ at http://127.0.0.1:8080/
npm run build      # validate content and build dist/ (what CI runs)
npm test           # unit tests (tests/unit/, no build needed), then checks of dist/
node tools/compare.mjs [ref] [routes…]   # what a change changed: dist/ files, and pages (DOM and map) against a git ref
```

The build checks every reference (atoms, polities, sides), dates and
coordinates, warns about border flip-flops that have not been reviewed, and
reports the first-load size.

Links into the site use the hash: `#/year/1658` (`#/year/-480` for 480 BCE),
`#/war/scanian-war/3`, `#/country/se/35`, `#/commander/napoleon/9`.

### Languages

Use the language selector or add `?lang=en`, `?lang=fr` or `?lang=sv` before the
hash in a link, for example `?lang=fr#/war/first-bremen-war/1`. Without an
explicit URL language, the site uses the saved selection, then the browser
preference, then English. The interface is available in English, French and
Swedish. French covers the historical catalogue, including the stories and map text.
Some French historical text was generated using offline machine translation.
Swedish covers selected historical content, with English as the fallback.
See the [translation guide](CONTENT_GUIDE.md#translations).

### Rebuilding the geometry (rarely needed)

The projected geometry (`site-data/atoms.topo.json`, `content/borders/atoms.json`)
and the keyframes are committed, so a normal build needs no downloads. The
build splits the topology in two (`site/topology.js`): the curated core, which
a first visit loads, and the rest of the world, which follows right after the
first render. To change the atoms, for example after adding a split:

```sh
npm run fetch-data   # Natural Earth + historical-basemaps into .cache/ (about 100 MB)
npm run geo          # rebuild atoms from Natural Earth and the splits
npm run draft        # fill keyframe gaps for new atoms (never overwrites existing assignments; names as in content/borders/draft-names.yaml)
```

### Tools

The tools read the content straight from `content/`, so they need no build
first.

| Command | What it does |
| --- | --- |
| `node tools/set-owner.mjs 1530,1600 russia RU-PSK` | Hand-correct atoms in drafted keyframes |
| `node tools/palette.mjs south-asia.yaml --region '^(IN\|PK)-'` | Recolour polities so that neighbours stand apart; `--region` also keeps apart polities shown together in a region |
| `node tools/rename-polity.mjs muscovy russia` | Rename or merge a polity id across all content |
| `node tools/split-from-hb.mjs 30-poland 1880 Germany memel "Memel land" LT-KL` | Cut atoms along a historical-basemaps border |
| `node tools/owners-at.mjs 1772-08-06 poland prussia` | Who owns which atoms on a date |
| `node tools/owner-history.mjs '^PL-PM'` | Every owner change of matching atoms, with its source |
| `node tools/land-changes.mjs scanian-war` | The land that changed hands between a war's sides, as its outcome shows it |
| `node tools/audit-anachronisms.mjs --atoms '^(DE\|PL)-'` | Borders that may be anachronistic, for checking |
| `node tools/box.mjs 21 52 1500` | A `?box=` value for opening the map on an area |
| `node tools/migrate/sweden.mjs` | One-off import from Sweden at War (already run; refuses to overwrite without `--force`) |
| `tools/migrate/*.mjs` (others) | One-off corrections, already applied; kept as a record |

## Deploying

Every push to `main` runs `.github/workflows/pages.yml`, which builds the site
and deploys `dist/` to GitHub Pages.

The deployed site also serves `shared/v1/` (the dial, colours, chevrons and
colour tokens) to the battle sites, `waw-battle-<id>`, which load them from
here. That folder is a public interface: a change that would break a battle
site goes into `shared/v2/`, and `v1` stays.

## Licence and data

Code and content are licensed under the GNU GPL v3.0 or later (see `LICENSE`),
because the border drafts are derived from historical-basemaps (GPL-3.0).
Contributions are accepted under the same licence.

- Borders: [historical-basemaps](https://github.com/aourednik/historical-basemaps)
  by André Ourednik and contributors, GPL-3.0, corrected by hand.
- Regions, coasts, lakes and rivers: [Natural Earth](https://www.naturalearthdata.com/),
  public domain.
- [topojson-client](https://github.com/topojson/topojson-client), ISC licence.
