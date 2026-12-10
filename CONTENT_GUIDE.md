# Content guide

How to add and edit wars, borders and polities. Everything lives in `content/`
as YAML or JSON. Run `npm run build` after editing: it validates everything
and tells you what is wrong and where. `node tools/build.mjs --check` validates
without writing `dist/`.

## Schema version

The file formats in this guide are **schema v1**, frozen on 2026-11-18 after
the Denmark–Norway and Poland pilot. Adding an optional field is fine.
Renaming or removing a field, or changing what one means, needs a migration
script in `tools/migrate/` that updates every file, and a note here.

## Principles

- **Neutral and plain.** Describe what happened and who did it. Avoid national
  framing ("our", "heroic", "treacherous") unless quoting. Migrated Sweden at
  War stories are told from Sweden's side and say so in their notes; new wars
  should give every side its due.
- **Sourced.** Every war lists its sources. Prefer sources a reader can open
  (Wikipedia, Britannica, academic or museum sites). When sources disagree on a
  number or date, say so in the text ("about", "some estimates") rather than
  picking one silently.
- **Dates and calendars.** Write dates as the sources usually give them, and
  add a note to the war when calendars differ (Old Style/New Style, or the
  Swedish calendar of 1700–1712).
- **Ongoing wars.** Set `end: ongoing`, and start the last step's body with
  "Last updated <date>." Update the date whenever the step is revised.
- **Borders are approximate.** Do not add precision the atoms cannot show.
  If a border matters to a story and no atom line follows it, add a split.

## Dates

Every date in the content (wars, steps, border events, keyframes, polity names,
capitals, peoples, labels) is written `YYYY`, `YYYY-MM` or `YYYY-MM-DD`,
quoted. A year before 1 has a minus sign and is counted as historians count it,
with no year 0: `"-480"` is 480 BCE, `"-44-03-15"` the Ides of March 44 BCE,
and the year after `"-1"` is `"1"`. The site shows such a year as "480 BCE".
Text that is shown as written (a step's `date`) says "480 BCE".

A date known only roughly starts with `c. `: `start: "c. -2334"`. It sorts
and draws like the plain date, and the site shows it as "c. 2334 BCE" (a war's
years in the lists, step and marker dates). Text shown as written says "c.
2334 BCE". Elsewhere (border events, polity names, capitals, peoples, treaty
lines) a "c." date sorts the same but the site shows no "c.". Keyframe dates
and `reviewed.yaml` dates are exact and may not have it.
Before about 1000 BCE most dates are approximate, and scholars disagree.
Follow one chronology per region and say so in a war's `notes` when it
matters:

- **Mesopotamia, the Levant and Anatolia**: the middle chronology (Hammurabi
  1792–1750 BCE, the fall of Babylon 1595 BCE).
- **Egypt**: the dates in Ian Shaw (ed.), *The Oxford History of Ancient
  Egypt* (2000).
- **China**: the dates of the Xia–Shang–Zhou Chronology Project for the Shang
  and Western Zhou (the Zhou conquest in 1046 BCE); from 841 BCE the dates
  are exact.
- **The Maya**: Long Count dates turned into Western dates with the GMT
  correlation 584285, in the proleptic Gregorian calendar (the dates most
  often quoted; sources that use 584283 or the Julian calendar give dates a
  few days earlier).
- **Elsewhere**: the dates the main reference work for the region uses.

## Content tiers

| Tier | What it has |
| --- | --- |
| A | Full story, 5–20 steps (the world wars and a few long wars have more) |
| B | Short story, 1–3 steps |
| C | Catalogue entry only: dates, sides, one-paragraph `summary`, sources. Steps may be omitted or have no body. |

Write tier C entries for a region's wars first, then upgrade the important ones.
A tier C entry needs `summary` and `sources`; it may have no steps, and is then
shown as a card in the war list instead of a link.

## Wars: `content/wars/<startyear>-<id>.yaml`

One file per war. A war that starts before year 1 is named with `bce` and the
year in four digits: `bce0499-greco-persian-wars.yaml`. Such files list in
reverse date order (the build sorts wars by date, whatever their names). A war shared by several countries is one file; tag each step
with the `countries` it involves so country views only show relevant steps.

```yaml
id: scanian-war              # used in links: #/war/scanian-war
name: Scanian War
start: "1674"                # YYYY, YYYY-MM or YYYY-MM-DD (quote it); "-480" is 480 BCE
end: "1679"                  # or ongoing
tier: A
summary: One paragraph for the catalogue and search.
countries: [se, dk, no, de]  # optional; derived from the sides' polities if left out
sides:
  - id: se                   # referenced by markers, arrows, areas
    name: Sweden
    polities: [sweden]       # polity ids; shown in full colour, others are muted
    ink: blue                # optional; default is the first polity's ink
    moves: Swedish and allied moves     # legend text for this side's arrows
    success: Swedish success            # legend text for this side's markers
notes:
  - Calendar or other caveats, shown under the story.
sources:
  - title: Scanian War (Wikipedia)
    url: https://en.wikipedia.org/wiki/Scanian_War
commanders: []               # optional: commander ids (see "Commanders"); lists the war
                             # under them even where no step is tagged (a tier C entry)
steps:
  - title: Lund, the bloodiest battle
    date: 1676–1677          # shown as written
    when: "1676"             # sort date for country and commander lenses, and the date for polity
                             # names and capitals; default: first year in `date`
                             # ("490–479 BCE" counts as -490; for a day range
                             # before year 1, add when:)
    borders: "1676-12-04"    # border state to show; default: `date`
    countries: [se, dk]      # optional, for country views
    commanders: []           # optional: commander ids; puts the step in their lenses (see "Commanders")
    view:                    # optional; default fits markers, arrows, areas and marker names
      center: [13.4, 55.8]   # lon, lat
      size: [420, 360]       # width, height in km
    body:
      - First paragraph.
      - Second paragraph.
    facts:
      - [Battle of Lund, "4 December 1676, Swedish victory"]   # label, value
    link: { href: https://…, text: Read more }   # optional
    markers:
      - kind: battle         # battle naval siege held taken event treaty toll air capital
        side: se             # whose success it was (or none)
        name: Battle of Lund
        date: 4 December 1676
        text: Popup text.
        lonlat: [13.19, 55.70]
        lp: r                # label position: r (right, default), l, t or b
    arrows:
      - side: se
        label: Charles XI
        phase: 1                                             # optional relative playback order
        via: [[13.8, 56.6], [13.5, 56.1], [13.2, 55.75]]   # smooth curve through points
        # or bezier: [p0, c1, c2, p1, c1, c2, p2, …]         # 1 + 3n points
        label_at: [13.9, 56.2]                              # optional label position
    areas:
      - style: occupied      # occupied gained pledged lost outline contested front
        side: dk             # colour and hatch come from the side's ink
        label: Occupied by Denmark–Norway                   # legend text
        atoms: [SE-M]        # atom references (see "Atom references" under Borders)
      - style: occupied      # a zone that does not follow atoms
        side: de
        polygon: [[14.1, 52.1], [15.0, 52.4], [14.6, 51.6]]   # [lon, lat] ring; or polygons: [ring, …]
      - style: front         # a front line, drawn in the side's ink
        side: pl
        label: Front, 13 August 1920
        line: [[20.1, 53.2], [21.0, 52.4], [21.6, 51.8]]      # or lines: [line, …]
```

Without a `view`, the build frames everything the step shows (markers,
arrows, areas) and leaves room for marker names and the zoom buttons. Views
and arrow curves are worked out in kilometres around the step's own centre, so
they are as true in Japan or Peru as in Europe.

Shared wars: a war told from several sides is one file. When adding steps to a
file migrated from Sweden at War, set `countries` on the new steps and leave
`se` out unless the step is about Sweden, so the Sweden view keeps its 67 steps.
Per-step `side_names` and `move_names` (maps from side id to text) override the
legend wording for one step.

Use arrow `phase` to show a sequence supported by historical sources. Give
each leg of a continuing route a later phase, and give overlapping movements
the same phase. A phase can cover a broad period when exact dates are unclear.
If a step uses phases, assign every arrow a positive integer and use
consecutive numbers starting at 1. Add the references to the war’s sources.

Text containing a colon followed by a space (`: `) must be quoted, or YAML reads
it as a mapping and the page would show "[object Object]". Use double quotes and
keep typographic quotes (“ ”) inside. The build rejects unquoted cases in names,
summaries, notes, step titles, dates, body paragraphs, facts and marker text.

### Outcome

A war with steps ends with its **outcome**, told after the last step:

```yaml
outcome:
  title: A peace dictated by France   # the outcome in a few words
  date: 1679                  # optional; default the war's end
  borders: "1680-02-01"       # optional; only for a peace after the period `end` names
  countries: [se, dk, de]     # optional, for country views, as on a step
  body:
    - How the war ended: the last fighting, the peace and who made it.
    - What each side won and lost, in land and in everything else.
  facts:
    - [Result, "Danish and Brandenburg victories in the field, a status quo peace"]
    - [Sweden lost, "The strip of Pomerania east of the Oder, to Brandenburg"]
    - [Killed, "…"]
  markers: []                 # optional, as on a step: the treaties
                              # view and link: optional, as on a step; the default view
                              # frames the whole war and the land that changed hands
```

- Write it from sources, as the steps are, and add them to the war's
  `sources`. Say who won, by whose account if historians disagree; the
  treaty or how the fighting ended; the land each side won or lost; and the
  other gains and losses: men killed, wounded and captured, ships, money
  (indemnities, tribute, the cost of the war), trade, titles, hostages.
  Give figures as the sources do, with "about" and ranges where they
  differ, and "by one count" for a figure the sources doubt. Keep dates in
  the war's calendar (its notes say which). Do not repeat the last step: the
  outcome steps back and weighs the whole war.
- List only sources you read, after the war's other sources.
- Facts: start with `Result`; then one fact per side for its land won or
  lost (name the places), or one `Land` fact when none changed hands; then
  losses (`Killed`, `Ships lost` …), money and the treaties. Leave out what
  the sources do not give.
- A treaty marker far from the fighting (signed in a distant capital) widens
  the view to take it in: leave it out, and name the treaty in the text.
- The map is drawn on `borders` (default the war's end; give the date of
  the peace if it came later, or an earlier date when a change at the end
  belongs to the next war, with a comment saying so). The site shades the land that changed hands
  between the sides, from just before the war (a border event dated only by
  the year or month the war starts in counts as the war's) to that date, in the winning
  side's ink: land whose old and new owners are both polities of the sides,
  where a side has the new owner and not the old. Land passing within one
  side (a union, a successor state), or to or from a polity that is no side,
  is left out; say so in the text if it matters. A war that ended without a
  peace keeps the default `borders`. If the map should show a change the outcome
  describes and does not, the border events are missing: add them in
  `content/borders/events/`, not an area.
- `taken_from: <side id>`: for a side the map draws no land for (a people
  without a realm on it, such as the Gauls): the land within 300 km of the
  war's markers, arrows and areas drawn as lines (not as `atoms`) that passed from no owner to another side
  is shaded as taken from it. Check with `node tools/land-changes.mjs` that
  only that side's land is shaded.
- `land: near`: shade only the land within 300 km of the war's markers,
  arrows and line areas, where the same polities traded land elsewhere in
  another war (`node tools/land-changes.mjs` lists such land as far from the
  fighting). A conquest of a whole realm keeps the default, far parts and all.
- `land: false`: shade nothing, where the polities cannot tell who won (the
  winner took over the loser's own polity), or where all the land they would
  shade changed hands in another war; say why in a comment.
- An outcome has no `when` (it sorts after the war's end, its last step and
  the peace), arrows, areas or commanders. A war that is `ongoing` has none.
  Without `countries` it shows in every country view of the war; in a war
  told from several sides, tag it as its steps are.

### Per-war checklist

- [ ] `id`, `name`, `start`, `end`, `tier`, `summary`, at least one source
- [ ] Sides list every combatant polity that appears on the map
- [ ] Each step has a `borders` date that shows the map as it was then
- [ ] Border changes from the peace are in `content/borders/events/`, not only in the text
- [ ] A war with steps has an `outcome`, written from sources
- [ ] Markers and arrows checked on the map at desktop and phone widths
- [ ] `npm run build` passes with no new warnings

## Commanders: `content/commanders/<id>.yaml`

A commander is a person whose campaigns a reader can follow across wars: they
pick the commander as they pick a country, and read every step tagged with
them and their trips in date order, their lens (`#/commander/napoleon`). One
file per commander; the file name is the id.

```yaml
id: napoleon                 # used in links and in step tags
name: Napoleon Bonaparte
born: "1769-08-15"           # dates as everywhere in the content
died: "1821-05-05"
summary: One paragraph, shown under their steps.
notes:
  - Optional caveats, shown under the summary.
sources:
  - title: Napoleon (Wikipedia)
    url: https://en.wikipedia.org/wiki/Napoleon
trips:                       # voyages, exiles and meetings that matter to their story, told as steps of their own
  - title: The return from Egypt
    date: 24 August – 16 October 1799
    when: "1799-08-24"         # sort date in their lens, and the date for polity names and capitals, as on war steps
    borders: "1799-10-16"
    journey:                   # the way they went, leg by leg
      - by: sea                # land, sea or river
        via: [[29.92, 31.2], [26.5, 33.6], [12.2, 37.6], [9.4, 41.9], [6.77, 43.42]]
      - by: land               # goes on from where the leg before ended
        via: [[5.05, 43.95], [4.83, 45.76], [2.35, 48.86]]
    body:
      - First paragraph.
    facts:                     # optional, as on war steps
      - [Landed in France, "9 October 1799, Saint-Raphaël"]
    markers:                   # optional, as on war steps, with no side
      - { kind: event, name: Coup of 18 Brumaire, text: Popup text., lonlat: [2.22, 48.84] }
```

- **Steps.** Tag a step with `commanders: [id]` when the commander took part
  in it in person; a war's `commanders` lists the war under them even where
  no step is tagged. The build refuses a commander with no tagged step.
- **Trips.** Travel that matters to the commander's story and is not told
  by a war step (an exile, a voyage home, a meeting of rulers) is a trip: a
  step in their file, written like a war step but with no sides, countries or
  commanders. Without a `view`, a trip frames its markers and its journey.
  Give a trip's facts as for a war; add its sources to the commander's.
- **Journeys.** Every trip needs a `journey`: the way the commander really
  went, from the sources, in legs. Start a new leg wherever the way of
  travel changes: `land`, `sea`, or `river` (boats on rivers, lakes and
  canals). The first leg starts at its first point; each later leg goes on
  from where the one before ended. Each leg is drawn as a smooth curve
  through its points, solid by land and dashed by sea or river, so give the
  towns, passes and ports in order, and enough points between them that the
  curve follows the road or keeps round the capes and islands; no kinks are
  needed. A way back that differs is drawn as it went; one by the same road
  is drawn beside the way out. The build warns when a voyage by sea runs over
  land the map draws (a port at either end may lie up to 10 km inland), and when a march
  by land runs over more than 25 km of sea.

## Battles: `content/battles.yaml`

A battle told at its own scale lives on a site of its own, one repository each,
made from https://github.com/matsakelarsson/waw-battle-template (its
`BATTLES.md` tells how). This file lists them; each opens from its war step in
a full-screen overlay, behind a "Watch the battle" button, and from the step's
address plus `/battle` (`#/war/thirty-years-war/10/battle`).

```yaml
- id: lutzen-1632            # the site is waw-battle-<id>
  name: Battle of Lützen
  war: thirty-years-war      # the war's id
  step: 10                   # the step it opens from, counted from 1
  url: https://matsakelarsson.github.io/waw-battle-lutzen-1632/   # optional; this is the default
```

The build checks the war and its step exist and that no step has two battles.
The battle sites load their dial, colours and tokens from this site's
`shared/v1/` (tools/build.mjs, `emitShared`): keep those files' interface, or
put a changed copy in `shared/v2/`.

## Polities: `content/polities.yaml`

A polity is anything that owns land on the map.

```yaml
- id: russia
  name: Russia                         # current name
  names: [["1547", Grand Duchy of Moscow], ["1721", Tsardom of Russia]]   # earlier names: [until, name]
  color: "#d3dccd"                     # light pastel; dark mode is derived
  ink: green                           # strong colour for arrows, hatching, markers
  countries: [ru]                      # modern countries it belongs to (for country views)
  aliases: [Russian Empire, RUS]       # historical-basemaps names / Natural Earth codes
  label: [37.6, 55.8]                  # optional preferred label position(s)
```

- Inks: blue red purple orange green teal brown magenta gold slate navy olive none.
- Topic files in `content/polities/*.yaml` (same format) are read together with
  `polities.yaml`; ids and aliases must be unique across all of them.
- `content/polities.auto.yaml` is generated by `npm run draft` for
  historical-basemaps names without a curated polity. To curate one, move it to
  `polities.yaml` and fix it. A curated polity that takes over all of an auto
  polity's aliases replaces it everywhere.
- `content/borders/draft-names.yaml` says how `npm run draft` (and
  `tools/draft-peoples.mjs`) read some historical-basemaps names before 800,
  before looking at aliases; from 800 on the names are read as they are. Names under `none`
  fail the state test (peoples, archaeological cultures, ways of life such as
  "Plain bison hunters"): their land is drafted with no owner. Names under
  `as` are drafted as another polity: a polity id, or the name of an
  automatic polity. This joins variant names ("Rome", "Italy" and "Roman
  Republic") and keeps a name from an alias of a later polity ("Egypt" would
  give modern Egypt, "Persia" Iran). Before 800, an automatic polity whose id
  a curated polity has already gets `-ancient` after it, for every year alike.
  A curated polity that continues across 800 is named under `as` by its id
  (`Champa: champa`), so that it stays one polity. A target written like an id
  that is no polity stops the draft.
- One continuous state is one polity with dated `names`, not several. To merge
  polities, add the aliases to the one you keep, then run
  `node tools/rename-polity.mjs <old> <kept>`.

## Peoples: `content/peoples/*.yaml`

A people is a group without a state in the sense of the state test (see
[What counts as a border](#what-counts-as-a-border)). It is drawn as a heat
mark, a soft, faint glow in its own colour with an italic name, on top of
whatever fills the land below it.

```yaml
- id: comanche
  name: Comanche
  color: "#e3b48f"                     # light pastel; dark mode is derived
  countries: [us, mx]                  # modern countries (for country views)
  note: Short, neutral text for the popup.
  sources:
    - {title: "Pekka Hämäläinen, The Comanche Empire (2008)", url: "https://…"}
  ranges:                              # each shape holds from its date until the next one
    - from: "1700"
      shape: [[-105.0, 41.0], [-101.5, 40.0], …]   # one ring, or a list of rings
    - from: "1750"
      shape: […]
  until: "1875-06-02"                  # optional: the heat mark ends here
  moves:                               # optional: migrations, one stage each
    - from: "1700"                     # the stage drawn from here…
      until: "1730"                    # …until here, as chevrons along the way
      path: [[-106.0, 41.5], [-103.0, 38.5], [-100.5, 35.5]]   # [lon, lat], the way they went
```

- Ids must be unique across polities and peoples.
- Shapes are rough on purpose: the edge is blurred about 100 km wide when
  drawn. Keep them to about 10–60 points, in longitude and latitude. Draw
  where the people lived and hunted at that date, not every place they
  reached.
- Each range holds until the next range's `from`, and the last one until
  `until` (or for good). `"-"` as a shape hides the people for that range,
  for example between a removal and a return.
- A heat mark does not lie on land a polity holds at that date. Where a
  polity takes only part of the people's land (a Greek colony, a Roman
  province, a kingdom of the people's own), add a range from that date that
  cuts the shape back to the land the people still held; where it takes all
  of it, end the heat mark. The exception is a fill after an agreed line
  over land the people still held (see
  [What counts as a border](#what-counts-as-a-border)): there the heat mark
  stays on top. A sliver of a few hundred km² at the blurred edge does not
  matter.
- `until` is when the people lost control of its land: a removal, a
  reservation or reserve, a treaty ceding the land, the end of armed
  resistance, or for peoples that kept their land into modern times a land
  claims settlement (Alaska 1971, Nunavut 1993). A people that has never
  ceded its land (the Innu) has no `until`. Say in the note what ended it.
  Before 800 a heat mark also ends when the people merged into a kingdom
  or the sources stop naming it (the Amorites, the Gutians); at any date,
  when the settlers died out or left (Norse Greenland, about 1450).
- A migration is a list of `moves`, one per stage the sources date (the
  Visigoths: across the Danube in 376, into Greece in 395, into Italy in 401,
  to Aquitaine in 418). The map draws a stage as chevrons in the people's ink
  from its `from` until its `until`, so it shows only while it is under way;
  a stage of a few months gets the year it happened. Give the ranges a shape
  for each stop, so that the heat mark moves with them: a range from the
  `until` of each stage. Draw the path along the way the sources describe
  (rivers, passes, coasts), not straight across. Stages show after `until`
  too: a people that moved on over a polity's land after its heat mark
  ended keeps its stages (the Ostrogoths, 473–493); for time on a polity's
  land before the heat mark ends, give a `"-"` range (the Visigoths in the
  empire, 376–418). A people the map shows as a polity all along can carry
  stages alone, with `"-"` as its one range, since a people needs at least
  one, and a `color` of its own, since the palette tool sees no neighbours
  for it (the Magyars, who are `hungary` in Etelköz (830–895) and after).
- `node tools/draft-peoples.mjs <name> <box> [years…]` writes drafts from the
  historical-basemaps snapshots to `content/peoples/drafts/`. Their shapes
  are coarse and sometimes in the wrong place (it puts the Comanche of 1500 in
  central Texas), so use them as a checklist of names and draw the shapes from
  the sources. Curate a draft and move it into a
  topic file; the build reads only `content/peoples/*.yaml`.
- After adding peoples, `node tools/palette-peoples.mjs` colours the new ones
  (those without a `color`) apart from the peoples near them at the same time.
- A people may share its id with a polity that never holds land, such as a war
  side (`comanche`, `apache`). It then takes that polity's name and its
  translations, and wars and heat marks name it the same way.
- A heat mark ends when the people lost control of its land: by removal,
  confinement to a reservation, or the end of armed resistance. Say which in
  the note.

## Colonial treaty lines: `content/treaty-lines/*.yaml`

A line that colonial powers agreed over land neither of them held. It is not
a border and fills nothing; the map draws it dashed, alternating the inks of
the two sides, and a click on it opens its note.

```yaml
- id: madrid-1750
  name: Treaty of Madrid
  sides: [portugal, spain]           # two polity ids; their inks alternate
  from: "1750-01-13"
  until: "1761-02-12"                # or periods: [[from, until], …]
  note: Short, neutral text for the popup.
  sources:
    - {title: "…"}
  lines:
    - path: [[-53.85, -34.25], …]    # drawn as it is, [lon, lat]
    - {river: Guaporé, lon: [-65.5, -59.9]}   # a Natural Earth river, the part
    - {river: Madeira, lat: [-10.4, -6.87]}   #   between these longitudes or latitudes
    - between: [[LY-], [EG-, SD-NO]]  # the border shared by two groups of atoms
                                      #   (atom references, see Borders)
```

- `node tools/treaty-lines.mjs` (also run by `npm run geo`) resolves `lines`
  into `site-data/treaty-lines.json`; the build stops if that file is out of
  date. YAML anchors (`&name`, `*name`) let several entries share a part.
- `between` follows the atom outlines, so use it when the modern border is
  the treaty line (most of the partition of Africa); draw a `path` where the
  treaty line differs from today's border.
- End a line when a treaty between the independent states replaces it.
  Split a line into entries where its parts were replaced on different
  dates (San Ildefonso: Peru 1851, Bolivia 1867, Paraguay 1872, …).
- Names and notes are translated in `map.yaml` under `treatyLines` and
  `treatyNotes`.

## Borders

### What counts as a border

A border on the base map must be a line that existed on the date shown. A line
**existed** if it was either

- **the edge of the land a state held**: its towns, missions, presidios, forts
  and the valleys and roads between them, or
- **a line agreed between states**: by treaty, arbitration or survey.

A line that was neither is **anachronistic**. It usually comes about in one of
three ways:

1. **A whole modern atom goes to a state that held only part of it.** The
   modern line then shows centuries early, and is often a straight survey
   line. Example: New Spain given all of Arizona and New Mexico in 1598. The
   37th parallel dates from 1850–1861 and the Arizona–New Mexico line from
   1863. Spain held the Rio Grande valley and, from 1691, the Santa Cruz
   valley.
2. **A people without a state is drawn as a state with hard borders.**
3. **A one-sided paper claim is drawn as a border.** Examples: La Salle
   claiming the Mississippi basin in 1682, Saint-Lusson the Great Lakes in
   1671, or a royal charter granting a drainage basin.

The rules that follow from this:

- **Who gets a border (the state test).** A polity gets a fill and a border if
  a central ruler or council governed a territory. Its rule (tribute, taxes,
  law) must reach beyond a single community. The Aztec Empire, the Tarascan
  state, the Maya states, the Inca and Hawaiʻi pass. Tribes and confederations
  do not, strong ones included (the Haudenosaunee, Comanche, Lakota, Powhatan,
  Cahokia). Their land is `none` on the base map, and the peoples are shown as
  **heat marks** (see [Peoples](#peoples-contentpeoplesyaml)).
- **Before an agreed line**, a state's fill covers only the land it held.
  Split the atom when that land is much smaller than the atom.
- **After an agreed line**, fill the area the treaty assigned, if the treaty
  named its limits: a river, a parallel, a watershed, a coast, or another
  agreed line. Peoples who still held the land, such as the Comanche between
  1821 and 1875, keep their heat marks on top of the fill. A treaty that
  hands over a claim without limits passes on only the land actually held.
  Examples: Fontainebleau in 1762 and San Ildefonso in 1800 for Louisiana.
- **One-sided claims** do not move borders. Mention them in the event notes.
- **Colonial treaties and treaties between independent states** are told
  apart. A line that an independent state agreed (a treaty or an
  arbitration) moves the fill as above. A line that two colonial powers
  agreed over land neither held (Tordesillas, Madrid 1750, San Ildefonso
  1777, Paris 1763 on the Mississippi, the Anglo-Russian Convention of 1825)
  does not fill anything: it is drawn as a dashed line in
  the inks of the two sides (see
  [Colonial treaty lines](#colonial-treaty-lines-contenttreaty-linesyaml)).

All regions apply these rules. `node tools/audit-anachronisms.mjs` lists
lines that still look suspicious (long straight lines, large atoms, peoples
drawn as states) for checking.

### Atom references

Wherever the content names atoms (keyframes, border events, curated ranges,
war step areas, colonial treaty lines, and `tools/set-owner.mjs`), a
reference means the same thing:

- `DK-84` is the atom and every split cut out of it, and their splits.
- `DK-84!` is the atom alone, without its splits.
- `DK-` is every atom whose id starts with `DK-`: a country's atoms.

When the owners of a keyframe or event reach an atom more than once, the most
specific reference wins, whatever order the owners are listed in: one that
names the atom itself (`DK-84~bornholm` or `DK-84!`), then its nearest named
parent, then a country prefix. So in a keyframe that gives `DK-83` to one
polity and `DK-83~jut` to another, `DK-83~jut~nschleswig` follows Jutland.
A reference that matches no atom stops the build, except in keyframes, where
it is a warning: a drafted keyframe can outlive an atom that a later geometry
build removed.

### Owners and dates

The owner of an atom on a date is the most recent assignment on or before that
date, from two sources merged by date:

1. **Keyframes**, `content/borders/keyframes/<year>.json` (`bce0480.json` for
   480 BCE; the build sorts them by date), drafted from
   historical-basemaps snapshots (and Natural Earth for today), from 3000 BCE
   on. Coastlines stay modern. They are drafts:
   correct them with `node tools/set-owner.mjs <years> <polity> <atoms…>`
   (atom references; a country prefix is written out atom by atom).
2. **Events**, `content/borders/events/*.yaml`: dated changes, usually treaties.

Every admin-1 region in the world is an atom. Outside the curated ranges below,
owners are historical-basemaps drafts, with automatic polities
(`content/polities.auto.yaml`) for names that have no curated polity yet, and
modern countries in `content/polities/world.yaml`. Events outside the curated
regions go in `events/world.yaml` until a region gets its own file. After
adding or renaming polities, `node tools/palette.mjs <polities file> --auto`
gives the new ones colours that stand apart from everything
they ever border, keeping curated colours.

```yaml
- date: "1658-02-26"
  note: Treaty of Roskilde.
  owners:
    sweden: [SE-M, SE-K, SE-N, DK-84~bornholm]
    "-": [XX-1]          # "-" means: fall back to the drafted keyframes
    none: [XX-2]         # no state: plain land (tribal lands, deserts)
```

- For borders, `none` always means no owner, in keyframes and events alike
  (`node tools/set-owner.mjs <years> none <atoms…>`), and `"-"` always means
  "nothing curated here": it falls back to the drafted keyframes, so it only
  belongs in events. (Peoples use `"-"` as a shape for a different thing:
  hiding the heat mark.)

- `content/borders/curated.yaml` lists date ranges in which keyframes are
  ignored for some atoms, so that hand-made borders are not overridden by
  drafts. Inside a curated range **every** change must be an event; nothing
  else will move the border. A range that starts on a keyframe's date (800,
  1815) takes over from the drafts there: an atom whose owner came from a
  keyframe loses it, unless an event on that date gives it one, so a draft
  before 800 does not run on into a range that starts in 800. Owners given by
  earlier events carry on. To carry a border across, give it an event on the
  range's first date, or start the range earlier. A range that starts between
  keyframes keeps the drafted owner until its first event. Curated so far:

  | Range | Atoms | Events in |
  | --- | --- | --- |
  | 800–1240 | Uppland, Södermanland, Västmanland, Närke, Västergötland, Dalsland, Östergötland, Småland, Öland and Gotland | `sweden.yaml` (the kingdom of the Svear from about 750 is in `danube-north-before-800.yaml`) |
  | 800–1240 | Holstein (with Wagria, `DE-SH~holstein~wagria`), Lauenburg and Lübeck, Hamburg, Mecklenburg-Western Pomerania (with Gützkow, `DE-MV~pomN~gutzkow`), the land around Brüssow and Gartz (`DE-BB~pomAll`) | `elbe-frontier.yaml`, `pomerania.yaml` (also `france-low-countries.yaml` for 843, `german-lands.yaml` for 962, `denmark.yaml` for Rügen and 1201–1227) |
  | 800–1000 | Saxony with Upper Lusatia, and the Saxon parts of Saxony-Anhalt, Thuringia and Brandenburg (with Lower Lusatia) | `elbe-frontier.yaml` (also `german-lands.yaml` for 962) |
  | 1000–1240 | Upper and Lower Lusatia on both banks of the Neisse (`DE-SN~olaus`, `DE-SN~pr1815~olaus`, `DE-BB~sax~nlaus`, `PL-DS~sax`, `PL-LB~sax`) | `elbe-frontier.yaml` |
  | 1121–1240 | Farther Pomerania (West Pomerania and the land of Słupsk) | `pomerania.yaml` |
  | 800–1240 | East Frisia | `east-frisia.yaml` (785 in `danube-north-before-800.yaml`) |
  | 800–900 | Lower Austria, Vienna, Burgenland and Styria | the owners of `danube-north-before-800.yaml` run on; `france-low-countries.yaml` for 843 |
  | 900–1240 | Burgenland | `german-lands.yaml` for 907; `eastern-march.yaml` explains it |
  | 1240–1815 | Sweden at War's map (Nordic, Baltic, Polish and Russian lands; in Germany only Swedish Pomerania, Bremen-Verden and Schleswig-Holstein) | `sweden-at-war.yaml`, `sapmi.yaml` |
  | 1240–today | Germany, Austria, the Czech lands, Switzerland, Liechtenstein, South Tyrol and Trentino (from 1815 also Swedish Pomerania and Bremen-Verden) | `german-lands.yaml` |
  | 800–1100 | The Czech lands: Bohemia, Moravia and Czech Silesia | `czech-lands.yaml` (907 in `german-lands.yaml`) |
  | 1815–today | Sweden, Norway, Denmark | `denmark.yaml` |
  | 800–900 | Scania and Halland | `east-of-the-sound.yaml` |
  | 800–1240 | Mainland Norway (without the Sámi mountains, `~fjell`, and Finnmark) and Bohuslän | `norway.yaml` (the petty kingdoms from about 700 are in `danube-north-before-800.yaml`, Viken and Bohuslän in the kingdom of the Danes from about 890 in `east-of-the-sound.yaml`) |
  | 800–1240 | Jämtland (without the Sámi mountains), Härjedalen (`SE-Z~harjedalen`) and Idre and Särna (`SE-W~idre`) | `norway.yaml` |
  | 800–1240 | Blekinge and Bornholm | `east-of-the-sound.yaml` (Blekinge in the kingdom of the Svear from about 890 is in `sweden.yaml`) |
  | 800–1240 | The Sámi mountains from Trøndelag and Jämtland to Troms (`~fjell`) and Finnish North Karelia (`FI-13`) | none: no polity held them (`curated.yaml` says why; the mountains also in `sapmi.yaml`) |
  | 800–today | Iceland, the Faroes, Greenland, Svalbard, Jan Mayen | `denmark.yaml` |
  | 1815–1945 | Schleswig-Holstein | `denmark.yaml` |
  | 1772–today | Poland, Lithuania, Latvia, Estonia, Belarus, Kaliningrad, right-bank Ukraine | `poland-lithuania.yaml` |
  | 800–today | Outer Hebrides, Orkney, Shetland, the Isle of Man | `british-isles.yaml` |
  | 800–today | Great Britain, Ireland, Jersey, Sark | `british-isles.yaml` |
  | 1066–today | France, Belgium, the Netherlands, Luxembourg | `france-low-countries.yaml` (also `central-europe.yaml` for Alsace-Lorraine, `italy.yaml` for Savoy and Nice 1860, `ww2.yaml` for 1940–1945) |
  | 800–today | Spain, Portugal, Andorra | `iberia.yaml` (Roussillon is in `france-low-countries.yaml`) |
  | 800–today | Italy (without Trentino and South Tyrol), San Marino, Malta, Monaco | `italy.yaml` |
  | 800–1236 | European Russia, left-bank and southern Ukraine and western Kazakhstan (to 1240 also Belarus, right-bank Ukraine and the Karelian and Ingrian atoms) | `rus-and-russia.yaml` |
  | 1236–today | European Russia and left-bank and southern Ukraine | `rus-and-russia.yaml`, `russia.yaml`, `ww2-east.yaml` |
  | 800–1801 | Georgia, Armenia, Azerbaijan, the northern Caucasus and Iranian Azerbaijan (East and West Azerbaijan, Ardabil) | `caucasus.yaml` |
  | 1801–today | Georgia, Armenia, Azerbaijan, the northern Caucasus, Kars–Ardahan–Artvin | `caucasus.yaml` |
  | 1809–today | Finland and Åland | `finland.yaml` |
  | 1812–today | Bessarabia and Transnistria (Moldova, Budjak, Khotyn) | `bessarabia.yaml` |
  | 800–1812 | Moldavia east of the Prut, the Budjak, Transnistria, Khotyn and Northern Bukovina | `balkans.yaml` (with `bessarabia.yaml` and `rus-and-russia.yaml`) |
  | 800–today | Hungary, Slovakia, Romania, the former Yugoslavia, Albania, Greece, Bulgaria, Cyprus, Turkey (without Kars, Ardahan, Artvin and Iğdır before 1801) and Carpathian Ruthenia | `balkans.yaml`, `anatolia.yaml` (Anatolia, and Turkey from 1922), `ww2.yaml` (1941–1945) |
  | 800–1801 | Kars, Ardahan, Artvin and Iğdır | `anatolia.yaml` |
  | 3000 BCE–800 | Egypt, Syria, Lebanon, Israel, Palestine, Jordan, Turkey, Cyprus, Iraq and Arabia | `near-east-bronze-age.yaml` (to 1200 BCE), `near-east-iron-age.yaml` (to 330 BCE), `near-east-classical.yaml` (to 800) |
  | 3000 BCE–800 | Greece, Albania, North Macedonia, Bulgaria, Ukraine and Moldova | `greece-before-800.yaml` |
  | 3000 BCE–800 | Romania, the former Yugoslavia, Hungary, the Alps, the German lands, Czechia, Slovakia, Poland, Belarus, Scandinavia, Finland, the Baltic, Iceland and the Faroes | `danube-north-before-800.yaml` |
  | 3000 BCE–800 | Italy, Malta, Corsica and the Maghreb, with the Algerian and Libyan Sahara and Western Sahara | `italy-maghreb-before-800.yaml` |
  | 3000 BCE–800 | Iberia with the Canaries, Madeira and the Azores, France (not overseas), the Low Countries and the British Isles | `west-before-800.yaml` |
  | 3000 BCE–800 | Iran | `iran-before-800.yaml` |
  | 3000 BCE–800 | Afghanistan, Uzbekistan, Turkmenistan, Tajikistan and Kyrgyzstan | `central-asia-before-800.yaml` |
  | 3000 BCE–800 | Georgia, Armenia, Azerbaijan and the northern Caucasus (Dagestan, Chechnya, Ingushetia, North Ossetia, Kabardino-Balkaria, Karachay-Cherkessia, Adygea) | `caucasus-before-800.yaml` |
  | 3000 BCE–800 | Pakistan, Kashmir and Ladakh, Himachal Pradesh, Punjab, Haryana, Delhi, Rajasthan and Gujarat | `south-asia-northwest-before-800.yaml` |
  | 3000 BCE–800 | The Ganges plain, Madhya Pradesh, Chhattisgarh, Odisha, Bengal and Bangladesh, the north-east, Nepal and Bhutan | `south-asia-north-east-before-800.yaml` |
  | 3000 BCE–800 | The Deccan and south India, the Andaman and Nicobar Islands, Lakshadweep, the Maldives and Sri Lanka | `south-asia-south-before-800.yaml` |
  | 3000 BCE–800 | China proper, Hainan, Hong Kong, Macau and Taiwan | `china-before-800.yaml` |
  | 3000 BCE–800 | Mongolia, Inner Mongolia but the Ordos, Xinjiang, Tibet, Qinghai and southern and eastern Siberia | `inner-asia-before-800.yaml` |
  | 3000 BCE–800 | Korea, Manchuria with Liaoning, Japan and the Russian Far East | `korea-japan-before-800.yaml` |
  | 3000 BCE–800 | Myanmar, Thailand, Laos, Cambodia, Vietnam, Malaysia, Singapore, Brunei, Indonesia, the Philippines and Timor-Leste | `southeast-asia-before-800.yaml` |
  | 3000 BCE–800 | Kazakhstan, European Russia, the Urals and western Siberia | `steppe-west-before-800.yaml` |
  | 3000 BCE–800 | Sudan, South Sudan, Eritrea, Ethiopia, Djibouti, Somalia and Somaliland | `nubia-horn-before-800.yaml` |
  | 3000 BCE–800 | West, Central, East and Southern Africa with Mauritania, Mali, Niger, Burkina Faso and Chad, Madagascar and the Atlantic and Indian Ocean islands (not overseas France) | `africa-south-before-800.yaml` |
  | 3000 BCE–800 | Mexico and Central America | `mesoamerica-before-800.yaml` |
  | 3000 BCE–800 | South America with the Falklands and South Georgia (not Rapa Nui or French Guiana) | `south-america-before-800.yaml` |
  | 3000 BCE–800 | The United States without Hawaii, Canada, St Pierre and Miquelon, Bermuda, the Bahamas and the Caribbean (not Guadeloupe, Martinique, Bonaire, Sint Eustatius or Saba) | `north-america-before-800.yaml` |
  | 800–today | Syria, Lebanon, Israel, Palestine, Jordan, Egypt | `levant.yaml` |
  | 800–today | Iran (without Azerbaijan before 1801), Iraq, Afghanistan, Uzbekistan, Turkmenistan, Tajikistan, Kyrgyzstan | `iran-central-asia.yaml` (`russia.yaml` for 1991) |
  | 1801–today | Iranian Azerbaijan (East and West Azerbaijan, Ardabil) | `iran-central-asia.yaml` |
  | 800–today | Saudi Arabia, Yemen, Oman, the United Arab Emirates, Qatar, Bahrain, Kuwait | `arabia.yaml` |
  | 800–today | India, Pakistan, Bangladesh, Sri Lanka, Nepal, Bhutan, the Maldives | `south-asia.yaml` |
  | 800–today | China, Mongolia, Taiwan, Hong Kong, Macau, eastern and southern Kazakhstan, Siberia without Sakhalin and the Kurils | `east-asia.yaml` (`russia.yaml` for 1917 and 1991) |
  | 800–today | Korea, Japan, the Ryukyu Islands, Sakhalin and the Kurils | `korea-japan.yaml` |
  | 800–today | Myanmar, Thailand, Laos, Cambodia, Vietnam, Malaysia, Singapore, Brunei, Indonesia, the Philippines and Timor-Leste | `southeast-asia.yaml` |
  | 800–today | Morocco, Western Sahara, Algeria, Tunisia, Libya, Mauritania, Mali, Niger, Burkina Faso, Chad, Sudan, South Sudan, Eritrea, Ethiopia, Djibouti, Somalia and Somaliland | `north-africa-horn.yaml` |
  | 1236–today | Western Kazakhstan (West Kazakhstan, Atyrau, Aktobe, Mangystau, Kostanay) | `east-asia.yaml`, `rus-and-russia.yaml` (1242, 1440), `russia.yaml` |
  | 800–today | Africa south of the Sahara, Madagascar, Mauritius, Réunion, the Comoros, Seychelles, Cabo Verde, São Tomé and Príncipe | `africa-south.yaml` |
  | 800–today | Canada, the United States (without Hawaii), Mexico (without Chiapas), Bermuda, Saint Pierre and Miquelon and the Caribbean | `north-america.yaml` |
  | 800–today | Central America, Chiapas, South America, the Falklands and South Georgia (without Rapa Nui) | `latin-america-north.yaml`, `latin-america-south.yaml` |
  | 800–today | Australia, New Zealand, Melanesia, Micronesia, Polynesia, Hawaii and Rapa Nui | `oceania.yaml` |

  Other event files (`central-europe.yaml`) correct drafts outside any curated range; there, the next keyframe can
  still override an event. `central-europe.yaml` is a first pass made for the
  Russia wave's maps (historical-basemaps has no snapshot between 1815 and
  1880) and now only holds Austria-Hungary's Austrian half (Istria, Trieste,
  Gorizia, Bohemia, Galicia) and Alsace-Lorraine. Wave 5 rewrote `balkans.yaml`
  and replaced `turkey.yaml` with `anatolia.yaml`. `italy.yaml` still lists Venetian Istria and
  Dalmatia in 1797 and 1805 and Italian Libya from 1912 (`libya-it`, also fixed in
  the 1914 and 1938 keyframes by `tools/migrate/libya-keyframes.mjs`), and `iberia.yaml` ends with three North African
  events (1031, 1069, 1147) that correct the drafts until the next keyframe. `german-lands.yaml` also
  opens with a few events before 1240 (907, 948, 962, 976, 983) that correct
  the drafts until the next keyframe (in the Czech lands, curated from 800
  to 1100, and in the Burgenland, curated from 900 to 1240, the 907 event
  holds until the next event), and
  `france-low-countries.yaml` does the same before 1066 (Verdun 843, Brittany
  851, the kingdoms of Burgundy 879/888, Ribemont 880, Lotharingia in the
  Empire 962, Burgundy in the Empire 1033); where Verdun and the events of 962
  move atoms of the curated ranges on the Elbe and in eastern Austria, they
  hold there until the next event.
- **What the base map shows.** The base map follows the borders states
  recognised at the time, by treaty or in practice. Military occupation,
  breakaway regions and front lines are drawn as areas in a war's steps,
  not on the base map. Exceptions, where an occupation lasted long enough to
  be the map of the time: the German and Romanian occupation of the Soviet
  Union in 1941–1944 (at six dates in `ww2-east.yaml`, as the Reichskommissariats
  and the military zone), the Finnish reconquest of 1941–1944, and, in
  `ww2.yaml`, the German annexations of Eupen-Malmedy, Alsace-Moselle and
  Luxembourg, the partition of Yugoslavia in 1941–1945 (the Independent State
  of Croatia, the annexations, German-occupied Serbia and Italian-occupied
  Montenegro, each region returning to Yugoslavia when it was liberated) and the
  Bulgarian annexation in Greece; and, in `korea-japan.yaml`, the American
  and Soviet military governments in Korea (1945–1948) and the American
  administration of the Ryukyu and Amami Islands (1946–1972); and, in
  `southeast-asia.yaml`, the lands Thailand gained by the Tokyo convention
  (1941–1946) and the Indonesian annexation of East Timor (1976–1999). The
  Japanese occupation of Southeast Asia (1941–1945), the Thai annexations of
  1943 in Malaya and the Shan states, the Indonesian Republic of 1945–1949,
  the Viet Minh, Pathet Lao and Khmer Rouge zones before 1975 and the
  First Philippine Republic are areas. In `north-africa-horn.yaml`
  Italian East Africa holds Ethiopia from 1936 to 1941 (the Ethiopian
  resistance is an area), and Western Sahara is one territory from 1976
  (Moroccan, Mauritanian and Polisario control are areas); Abd al-Qadir's
  state in Algeria, the Rif Republic, the Dervish state, Azawad and the
  zones held by rebels and jihadist groups in the Sahel are areas.
  In `africa-south.yaml` Rhodesia (1965–1979) and Zimbabwe Rhodesia are
  `zimbabwe` under their own names, and the bantustans are not shown;
  Biafra, Katanga, South Kasai, the Ambazonian, Casamance and Cabinda
  rebels, UNITA's Jamba, RENAMO's bases and the zones of the Congo wars are
  areas.
  Somaliland, which no United Nations member recognised until Israel did in
  2025, is shown on its own from 1991 because it has governed itself since. Occupied France, the Low Countries, Denmark,
  Norway, Greece, Albania after 1943, Italy after the armistice and Hungary
  in 1944 are areas. Abkhazia,
  South Ossetia, Transnistria, Karabakh, Crimea after 2014 and the occupied
  parts of Ukraine stay with the state they are recognised as part of.
  Germany's 1938–1939 annexations, the Protectorate of Bohemia and Moravia,
  the Napoleonic satellites and annexations, and the Allied occupation zones
  of Germany (1945–1949) and Austria (1945–1955, with Vienna under four-power
  rule like Berlin) are on the base map.
- **Protectorates and vassals** keep their own polity until they are annexed
  or ruled directly: Bukhara and Khiva, Hyderabad and the princely states,
  Joseon until 1910, Tunisia, and in Southeast Asia Annam, Cambodia, Luang
  Prabang, the Malay states, Brunei, Sulu (until 1904), Yogyakarta and
  Surakarta, and the Lao and Malay vassals of Siam; in Africa Tunisia and
  Morocco under French protection (1881, 1912), Baguirmi, Darfur under the
  Condominium (1898–1916), Aussa as a tributary of Ethiopia (1896–1936),
  the Bulala under Bornu, the Somali sultanates of Hobyo and Majeerteen
  until Italy's conquest, and the Midrarids under the Fatimids. Colonies ruled directly
  take the colonial power's polity.
  Before 800 the small vassals of an empire, which the sources hardly
  name as states of their own (the city-states of Canaan under Egypt, the
  dynasts inside a Roman or Persian province), take their overlord's fill;
  the larger client kingdoms (Armenia, Commagene, Judea, Nabataea) keep
  their own polity.
- **The Franks and the Elbe.** The Frankish Kingdom is `carolingian` from
  Clovis on, named Frankish Kingdom until the imperial coronation
  (800-12-25), so its fill runs on across 800; at Verdun (843) West and East
  Francia split off, and Lothair's middle kingdom stays `carolingian`. Of
  the Frisian lands only East Frisia is drawn East Frankish from Meerssen
  (870-08-08), where Louis the German took most of Frisia; the rest follows
  at Ribemont (880).
  In 800 the Franks hold Saxony to the Elbe and Thuringia to the Saale, and
  Nordalbingia (`DE-SH~holstein!`) from about 810. Beyond, the land is
  `none`, with heat marks for the peoples the sources name, cut back to the
  land no state held: the Obotrites (789–1167), the Wilzi (789–983, to the
  Havel and the Spree) and the Lutici (983–1167), the Hevelli (about
  845–1157), the Rani (955–1168; Rügen has no mark before) and the Sorbs
  (about 631–963); before 789 one Polabian Slavs mark covers the unnamed
  north. The Sorbian lands are East Frankish from 929; from 963 Lower
  Lusatia, east to the Bober, and Upper Lusatia (Milsko), east to the Queis,
  are in the Empire. Bolesław I holds both for Poland from about May 1002
  to the Peace of Poznań (September 1005) and again from 1007, keeps them
  at the Peace of Bautzen (30 January 1018), and Mieszko II loses them in
  September 1031. Until 1815 Lusatia moves whole, on both banks of the
  Neisse, which no source makes a border then: it is curated until 1240 so
  that the drafts' Polish line on the Neisse (keyframes 1000–1200) does not
  show, and later events move both banks together. In 1815 the land east
  of the Neisse passes to Prussia, except the Reichenau land (Bogatynia,
  `PL-DS~sax~reichenau`): the new line follows the Wittig to the Neisse,
  and the land south of it stays Saxon until 1945. Farther Pomerania is
  Pomeranian from 1121, Hither Pomerania with Gützkow and Demmin
  (`DE-MV~pomN~gutzkow`, south of the Ryck) from about 1128, and both are
  in the Empire from 1181 (`pomerania.yaml`); Wagria and
  Polabia (`DE-SH~holstein~wagria`, `DE-SH!`) pass to the Empire in 1143,
  Brandenburg in 1157 (with the Uckermark, which was Pomeranian from about
  1170 to 1250) and Mecklenburg in 1167. The splits are in
  `splits/99n-saxon-frontier.geojson`. In the south-east the Magyars hold
  Vienna and the Burgenland from 907; Vienna is in the Austrian march from
  976, and the Burgenland stays Hungarian (`eastern-march.yaml`).
- **The Holy Roman Empire.** Until 1500 the Empire is one polity (`hre`), with
  Bohemia, Habsburg Austria (from 1282) and the Swiss Confederacy (from 1291)
  separate. From the Diet of Augsburg (1500-07-02) the larger territorial
  states are shown; the many small states (ecclesiastical states, imperial
  cities, counts) stay grouped as `hre` until 1803–1806. Habsburg Hungary,
  Bohemia and the Austrian lands are one polity (`habsburg`) from 1526.
  The Low Countries follow the same rule until they pass to Burgundy
  (1384–1443); Liège, Lorraine and Habsburg Upper Alsace are shown from 1500.
- **France** is one kingdom: the great fiefs (Normandy, Aquitaine, Champagne…)
  are not shown, except the lands of the English crown (Normandy 1066–1144, the
  Angevin lands 1154–1204/24, Gascony to 1453, the Brétigny lands 1360–1372,
  Lancastrian France 1419–1450, Calais 1347–1558), Brittany (to 1532; before
  845 the Breton kingdoms, drawn as `brittany` under that name), Flanders
  (to 1384), Toulouse (to 1229/1271) and the Valois Burgundian state
  (1363–1477). Imperial and foreign lands are separate until they joined France.
- **Iberia.** Córdoba (emirate, caliphate 929, taifa 1031); Asturias/León,
  Castile (joined with León 1037–1065, 1072–1157 and from 1230), Pamplona/Navarre,
  the Catalan counties (Frankish to 988) and Aragon (Crown of Aragon from 1137),
  Portugal (1128); the taifas after 1031, the Almoravids (1086–1147), the
  Almohads (1147–1228), Ibn Mardanish's and Ibn Hud's Murcia, Niebla and Nasrid
  Granada (1238–1492). A province changes hands with its main town. Castile and
  Aragon become `spain` on 1516-01-23; Portugal stays Portugal in 1580–1640.
  Gipuzkoa (`ES-SS`), which neither the Visigoths nor the emirs held, is
  `none` until Pamplona accepts Frankish overlordship (806), with the Basque
  heat mark until then.
  Ceuta, ruined in the Berber revolt (about 740), is `none` until Córdoba
  (931); Melilla goes with Nekor (710) until Córdoba (927). The Canary
  Islands are `none` until the conquest, Las Palmas with Gran Canaria (1483)
  and Santa Cruz with Tenerife (1496), with heat marks for the islanders of
  each island from 1341 (`peoples/africa.yaml`).
  Gibraltar is too small to be an atom (use a marker or a polygon area).
- **Italy.** Carolingian to 888, the Kingdom of Italy to 962, then `hre` until
  Frederick II's death (1250-12-13), except Venice, the Papal States and, from
  1100, Genoa and Pisa; in the south Benevento, Salerno, Capua, Naples, Gaeta,
  Byzantium, the emirates of Sicily and Bari, then the Normans (Apulia 1042/1059,
  the County of Sicily 1061–91, the Kingdom of Sicily 1130). After 1250 the
  regional states are shown, with the cities not yet under a bigger neighbour
  grouped as `italian-communes`. After 1282 island Sicily and peninsular Naples
  are separate (the Two Sicilies from 1816). Naples, Sicily, Sardinia and Milan
  keep their own polities under Aragonese, Spanish or Austrian rule.
- **The Balkans and Hungary.** Bulgaria, Byzantium, the Franks and the Avars
  in 800; nothing changes hands on that date. The Slavs of the interior
  (Macedonia, Kosovo, the Morava valley, inland Albania, Epirus and Duklja)
  have no owner until Bulgaria takes the western Danube plain and Wallachia
  (about 805), Serdica's hinterland (809), Macedonia (about 850) and inland
  Albania (904), Byzantium Epirus (theme of Nicopolis, about 899) and Duklja
  has a prince of its own (about 1000). Serbia is drawn from Višeslav (about
  780, with Bosnia and Hum from about 842, Travunia about 847), Croatia from
  Frankish overlordship in northern Dalmatia (803); the Byzantine towns and
  islands of Dalmatia are Croatian from 1069. Great Moravia (833) and the
  Magyars (895–907); Samuel's Bulgaria and Basil II's conquest (1018). Croatia
  is its own kingdom in union with Hungary (1102–1527); the Second Bulgarian
  Empire (1185), Nemanjić Serbia, Bosnia (1180), Zeta and the Albanian
  principalities (1355) follow. The Latin states of 1204 are separate (Latin
  Empire, Thessalonica, Achaea, Athens, the Archipelago, Epirus). Ottoman
  vassals (Wallachia, Moldavia, Transylvania, Ragusa, Serbia from 1817,
  Bulgaria 1878–1908, Eastern Rumelia, the Cretan State) are shown as their
  own states. After Mohács (1526) the line between Habsburg Royal Hungary,
  Zápolya's kingdom (later Transylvania) and Ottoman Hungary moves with each
  fortress that fell; the Great Turkish War changes the map at Karlowitz
  (1699), the Balkan Wars at the treaties of 1913, and Kosovo is shown from
  its declaration of independence (2008-02-17). The Second World War is in the
  war files, except the Vienna Awards and the Treaty of Craiova. Fiume
  (Rijeka) is too small to be an atom; use a marker.
- **The Czech lands before 1100.** No owner in 800; the Bohemians (805) and
  the Moravians (822) have heat marks. Great Moravia holds Moravia from 833
  (its overlordship over Bohemia, 890–895, is not a fill), the Přemyslids
  Prague and central Bohemia from 880 and all Bohemia from 907, when the
  Magyars take Moravia. Boleslaus I takes Moravia after the Lechfeld
  (955-08-10); Poland holds it 999–1019, and keeps the land around Cieszyn
  (`CZ-MO~pl1938`). From 1100 the drafts take over. Each heat mark is cut
  back to the land no state held. In Slovakia, Pribina's Slavs of Nitra have
  a heat mark from about 827 until Great Moravia takes the land (833,
  `balkans.yaml`); no source names a people for the rest of Slovakia before
  then, so it has no mark.
- **Anatolia and the Levant.** The Abbasid frontier (thughur) and the
  Byzantine reconquest (934–1045); Artvin and Ardahan with Ashot I's Iberia
  from about 813; Rum, the Danishmendids and the crusader
  states after 1081; the Ilkhanate (1243) and the Turkish beyliks
  (`anatolian-beyliks` groups the smaller emirates); the Eretnids, Karamanids,
  Kara Koyunlu and Aq Qoyunlu; the Ottomans, who stay on the base map until
  the sultanate is abolished (1922-11-01), after which all of Turkey is
  `turkey` (Hatay from 1939). The Allied, Greek, Italian and French zones of
  1918–1923 are war-step areas. In the Levant: the Tulunids, Ikhshidids,
  Hamdanids, Fatimids, the crusader states, the Zengids, Ayyubids and Mamluks;
  Ottoman from 1516–1517; Muhammad Ali's Egypt from 1805 (with Syria
  1833–1840); the mandates of 1920; the territories Israel occupied in 1967
  are war-step areas, and Palestine is shown from the 1988 declaration.
- **Rus' and the steppe.** The forest peoples before the Rus' and the nomads
  of the steppe have no state and are `none`, with heat marks
  (`peoples/europe.yaml`): the East Slavs one by one, from the date a source
  first names each (the Volhynians about 845; the Slovenes of Lake Ilmen, the
  Krivichs, Polans, Severians and Vyatichi 859; the White Croats 907; the
  Dregovichs about 950) until Rus' took its land (862–993), the Veps, the
  Merya and Muroma (to 988), the Mari and Mordvins (to 1585, giving way to
  Volga Bulgaria, to the Rus' towns of Ryazan, Nizhny Novgorod and Vyatka,
  to Russia's Temnikov (1536) and to the Mordvin lands and the Hill side of
  the Volga with Kazan in 1552), the Komi (about 1113–1472) and the Bashkirs
  (about 850–1557); on the steppe the Pechenegs
  (on the Syr Darya from about 750, between the Ural and the Volga from about
  780, from the Don to the Danube 895–1061) and the Cumans and Kipchaks
  (1050–1239), and the Oghuz (about 780–1242, from the Syr Darya to the
  lower Volga; `peoples/central-asia.yaml`). The Khazars, the Magyars of Etelköz
  (830–895) and Volga Bulgaria are states. Kievan Rus' grows from Novgorod
  (862) and Kiev (882) to the Vyatichi (965), Rostov and Murom (988) and
  Volhynia (993); Polotsk has its own princes from 1001, and the
  principalities of the break-up start in 1132. The Golden Horde and the
  khanates after it hold the steppe and their towns, not the forest and the
  hills whose peoples only paid them tribute (`held-land/europe.yaml`,
  `99m-europe.geojson`): the steppe of southern Tambov and Penza
  (`RU-TAM~steppe`, `RU-PNZ~steppe`, the Wild Field from 1502 until Tambov,
  1636, and Penza, 1663), the Horde town of Mokhshi (`RU-PNZ~mokhshi`, 1242
  to about 1377), and the Nogai steppe south of the Bashkir hills of
  Orenburg (`RU-ORE!`; `RU-ORE~east` beyond Orsk) and east of those of
  Chelyabinsk (`RU-CHE!`), the last two without a ruler from 1634 until
  Russia's forts (1735, Chelyabinsk 1736). On the lower Volga Russia holds
  the river and its towns from 1556 and 1586; the steppe east of it
  (`RU-SAR~steppe`, `RU-VGG~steppe`, `RU-AST~steppe` beyond the Akhtuba) is
  the Nogais' until 1634. The Kalmyks hold the land east and south of the
  Yaik (`KZ-ATY~east`, `KZ-ZAP~east`, `KZ-AKT`, `RU-ORE~south`) from 1631,
  when Mangyshlak is left to its Turkmens. In 1634 they break the Nogai
  Horde and take the steppe between the Yaik and the Volga as far as
  Saratov's; Tsaritsyn's (Kalmyk from 1639) and Astrakhan's are left without
  a ruler. They take Mangyshlak in 1639, withdraw east of the Yaik in 1644,
  and hold both banks of the lower Volga (with `RU-KL`) from Daichin's oath
  of 1655 until 1771. East and south of the Yaik the Kazakhs take over by
  1724 and Russia in 1824; Mangyshlak stays Kalmyk until 1771. The Bashkir
  hills (`RU-ORE~north`, `RU-CHE~west`), Temnikov (`RU-MO~temnikov`, 1536)
  and the Hill side of Mari El (`RU-ME~hill`, 1552) are cut apart for Russia's
  dates; the Meadow Mari (`RU-ME!`) follow in 1585, and `RU-TAM!` is the
  Tsna forest. The southern Udmurts (`RU-UD!`) go to the Horde's Bulgar ulus
  and then to Kazan, which ruled them directly through its Arsk district;
  the northern Udmurts on the Cheptsa (`RU-UD~north`) go with Vyatka to
  Moscow in 1489, and before that have no owner, like Vyatka. Three cuts in
  Siberia (`RU-IRK~north`, `RU-KYA~minusinsk`, `RU-KHA~amur`) follow no
  survey line and are drawn irregular.
- **The Baltic, the Slavs of the west and Sápmi.** The West Slavs are drawn
  one by one, from the date a source first names each (the Bohemians 805,
  the Moravians 822, Pribina's Slavs of Nitra about 827, and from the
  Bavarian Geographer, about 845, the
  Silesians, Vistulans, Lendians, Goplans and Wolinians), until Great
  Moravia, Bohemia, Poland or Rus' took their land (833–999); the
  Pomeranians from 1100, when the drafts stop drawing Pomerania Polish, to
  1121. The Slavs between the Elbe and the Oder are in "The Franks and the
  Elbe". Land no source names a people for has no heat mark. The Old
  Prussians and Yotvingians (to 1283), the
  Lithuanians before Mindaugas (to 1236), the Curonians, Semigallians,
  Latgalians, the Livonians (about 1113–1206), the Estonians (to 1227), the
  Votes and Izhorians (1069–1150), the Finns and Tavastians (to 1249) and the
  Karelians (to 1278)
  are `none` with heat marks until a polity took their land; where a polity
  took part of it first (the Danish and German conquest of Estonia,
  1219–1224), the heat mark gives way there. The Sámi have a
  heat mark until the Treaty of Strömstad (1751), and in the east until
  Sør-Varanger was divided (1826). Taxing them is not counted as holding
  their land, since two or three crowns taxed the same siidas and no line
  divided the inland: a crown holds only where its settlers, forts,
  churches and courts were, or where a treaty left it the only crown to tax
  them. So the outer coast of Finnmark (`NO-20~coast`) is Norway's from
  Vardø (1306), the Bothnian coast Sweden's from Umeå and Bygdeå (1314,
  `SE-AC!`) and Piteå and Luleå (about 1330, `SE-BD!`), and the fjords of
  Finnmark (`NO-20!`) Denmark-Norway's from Knäred (1613); the mountains
  from Trøndelag and Jämtland to Troms (`~fjell`) are `none` until
  Strömstad. The Lapp marks (`SE-BD~lappmark`, `SE-AC~lappmark`,
  `FI-10~lappmark`) and inner Finnmark (`NO-20~vidda`) stay `none` until
  Karl IX's churches and markets (1606); inner Finnmark is Swedish until
  1751, and Sør-Varanger (`NO-20~varanger`), shared by Norway and Russia,
  is `none` until 1826. In the east the Lop' land, which the Karelians
  settled (`RU-KR~lop`), is Novgorod's from about 1400, the White Sea coast
  (`RU-MUR~ter`) from 1466, Kandalaksha from 1517 and Kola from 1583; the
  Kola inland is `none` until 1826 (`events/sapmi.yaml`,
  `events/rus-and-russia.yaml`, `held-land/europe.yaml`,
  `99m-europe.geojson`). The heat mark follows the land no polity held,
  with a range at each of these dates; only in the southern mountains
  (Røros, Femunden, Idre, Härjedalen and western Jämtland), where no source
  dates the edge of the farms, does it lie on the fills of the polities that
  held the valleys (the Norse petty kingdoms, Norway, Denmark,
  Denmark-Norway and Sweden), until Strömstad.
- **The Caucasus.** Abbasid Arminiya in 800, with Kakheti (about 786) and
  Hereti (about 787) on their own, then the emirates of Tbilisi
  (833), Shirvan (861) and Derbent (869), Bagratid Armenia (885) with Tashir
  (979), Syunik (987) and Khachen, the Sajids, Sallarids, Shaddadids
  (`arran`) and Rawwadids; Georgia united in 1008; the Seljuks, the
  Eldiguzids (1136), the Mongols and the Ilkhanate, the Chobanids, Jalayirids,
  Timurids, Kara Koyunlu and Aq Qoyunlu, then Safavid Persia (1501) and the
  Ottoman conquests of 1578–1607 and 1723–1735. Georgia splits in 1463–1465
  into Kartli (`georgia`), Kakheti, Imereti, Samtskhe, Mingrelia, Guria and
  Abkhazia. Vassal kingdoms stay on the map as their own states. The
  khanates (Karabakh, Ganja, Sheki, Shirvan, Baku, Quba, Derbent, Talysh,
  Javad, Erivan, Nakhchivan) are shown from Nader Shah's death (1747);
  Erivan and Nakhchivan are Persian again from 1795. North of the mountains:
  Alania (from about 890, when it broke free of the Khazars; before that its
  land is `none` with a heat mark for the Alans), Sarir and the Dagestani
  principalities (`dagestan`) and Kabarda (from 1395). The Circassians (from
  969, after the Zygii) and the Chechens and Ingush (from the 7th century)
  had no ruler over them all and have heat marks (`peoples/europe.yaml`)
  until Russia conquered them (1864, 1859); their land is `none`. Krasnodar
  beyond the Kuban (`RU-KDA~transkuban`) is `none` until the Treaty of
  Adrianople (1829), when Russia's claim to it is agreed with the Ottomans;
  the Crimean Khanate and then Russia (1783) hold only the right bank.
- **The British Isles.** Dumnonia is `cornwall`, named Dumnonia until 710.
  The Anglo-Saxon kingdoms and the Danelaw until England
  (927/954; Mercian client kingdoms are shown as Mercia); Wales until 1283, with
  the Marcher lordships under the English crown from 1070/1093; Pictland, Dál
  Riata and Strathclyde becoming Alba/Scotland; Viking Dublin; the Lordship of
  Ireland and the Irish lordships (Gaelicised Anglo-Norman lordships such as
  Desmond count as Irish) until the Tudor conquest (1556–1603); the
  Commonwealth union 1653/54–1660; Great Britain 1707; the United Kingdom 1801;
  the Irish Free State 1922.
- **The Viking Age.** Norse rulers who held land are polities: the Danelaw and
  York, Dublin, the Isles, Orkney under the Norwegian crown, Normandy inside
  West Francia, the Rus' from 862. Norse settlement on land no polity held has
  a heat mark, the Norse settlers (`peoples/norse.yaml`): Ladoga and the
  Volkhov (753–862), the Faroes (about 825–1035), Iceland (874–930) and
  Greenland (about 985 until the settlements were gone, about 1450). The
  label "Vikings" over Scandinavia runs from 793 to 1066.
- **Scandinavia before 1240.** The peoples are drawn one by one, as the
  sources name them, never as one Scandinavian mark: the Svear (from
  Tacitus, 98), the Götar (Ptolemy, about 150), the Danes (about 500), and
  the Gutar, the small lands of Småland and the peoples of Norway that
  Jordanes lists and scholars can place (551). Land no source names a people
  for has no heat mark.
  The kingdoms: Norway's petty kingdoms (about 700); Harald Fairhair's Norway
  on the coast from Agder to Møre after Hafrsfjord (about 885), as modern
  historians see it, with the earls of Lade in Trøndelag and Hålogaland drawn
  among the petty kingdoms until Earl Hákon rules the west too, first for
  Harald Bluetooth (about 970, drawn as Denmark's), then on his own (about
  975); Olaf Tryggvason (995), Svolder (1000, Denmark's but for the
  Uplands and Telemark), Nesjar (1016), Cnut (1028) and Magnus (1035); the
  Uplands and Telemark keep their petty kings until Olaf Haraldsson (about
  1018), when Idre and Särna, counted to Østerdalen, join Norway with them.
  Jämtland governed itself with no king: it is `none`, under the heat mark
  of the Jamts from the Frösö runestone (about 1030), until King Sverre
  conquers it (1178); Härjedalen (`SE-Z~harjedalen`) is Norway's from about
  1100 (`events/norway.yaml`). All three are Sweden's from the Treaty of
  Brömsebro (13 August 1645, `events/sweden-at-war.yaml`). Denmark: about
  710, Zealand 726, Scania, Halland, Bohuslän and Viken about 890, as
  Ohthere and Wulfstan describe them (Viken and Bohuslän until 995),
  Bornholm, a kingdom of its own in Wulfstan's day, about 1080, Blekinge
  about 1200 (`events/east-of-the-sound.yaml`). The
  kingdom of the Svear holds the land around Lake Mälaren from about 750
  (Birka). Möre and Öland (`SE-H!`, split from the rest of Kalmar,
  `SE-H~north`), Gotland and Blekinge are drawn in it from about 890
  (Wulfstan), Västergötland, Dalsland, Östergötland and the rest of Småland
  from about 1000, when Olof Skötkonung ruled both the Svear and the Götar;
  from then on it is Sweden (`events/sweden.yaml`). The Gutar keep their heat
  mark over the fill: they governed themselves, paying tribute, until Valdemar
  IV took Gotland (drawn Danish from 1360).
- **Iran, Iraq, Afghanistan and Central Asia.** The Abbasids in 800, then the
  Tahirids (821), Saffarids (861), Samanids (873), Alids of Tabaristan,
  Ziyarids, Buyids (934–1062), Ghaznavids (962) and Karakhanids (999); the
  Seljuks (1038–1157), Khwarazmshahs, Ghurids and Qara Khitai; the Mongols
  (1220), the Ilkhanate (1256) and the Chagatai Khanate (1260); the break-up
  of 1338 (Jalayirids, Chobanids, Injuids, Muzaffarids, Kartids, Sarbadars);
  Timur (1370–1405), the Kara and Aq Qoyunlu; then Safavid `persia` (1501),
  the Shaybanids (`bukhara`, 1500), Khiva (1511), Babur and the Mughals in
  Kabul (1504) and Kandahar, the Ottomans in Iraq (1534), the Hotaki (1709),
  Nader Shah, the Durrani Empire (`afghanistan`, 1747), Kokand, the Qajars
  (1779/1794) and the Russian conquest (1862–1895). In Afghanistan in 800 the
  Kabul Shahis, the Zunbils and the kings of Bamyan (`bamyan`, about 758–870)
  are outside the caliphate, which holds Bost with Sistan. Tribal lands with
  no state (Ghor before the Ghurids, Nuristan before the Ghaznavids, the
  Turkmen steppe 1599–1881, Kyrgyz lands after 1570 and 1758) use `none`;
  the Daylamites have a heat mark over their highlands north of Qazvin
  (`IR-28~daylam`, no owner from about 500, when the sources name them)
  until they join the Zaydi state of Tabaristan (914). The oasis states hold
  their oases (`held-land/central-asia.yaml`): Merv (`TM-M~merv`) and the
  Amu Darya (`TM-L~amu`) until Russia takes the Karakum (1884), with a heat
  mark for the Turkmen; Russia holds only Krasnovodsk (`TM-B~krasnovodsk`)
  from 1869 until Geok Tepe (1881), when it takes Akhal and the Balkan
  steppe; Sistan (`AF-NIM~sistan`) until the Afghan–Baluch border (1896),
  when Afghanistan takes the desert south of it and Britain the
  Chagai desert (`PK-BA~chagai`). The Ustyurt plateau (`UZ-QR~ustyurt`)
  goes with the nomads of Mangyshlak, not with Khwarazm, until 1873. Two
  straight lines are left between nomad realms: 45.9° N in the Betpak-Dala
  and the old Aral shore east of Karakalpakstan.
- **Arabia.** Abbasid governors in the Hejaz, Yemen (with Jazan, Ziyadid
  819–1022) and Bahrayn in 800; Najd (from 750), Asir, Dhofar and Hadramawt
  (from the Ibadi revolt, 748) are `none` until a state takes them. The
  Qarmatians (899) and their successors in eastern Arabia (`hasa`), the Yemeni
  dynasties (Ziyadids, Yufirids, the Zaydi imams, Sulayhids, Rasulids,
  Tahirids), the Sharifate of Mecca (`hejaz`, 967), Oman and Hormuz (the
  Omani coast 1320–1622), the Portuguese, the Ottomans (1517–1918), the Saudi
  states (`saudi-arabia`, 1744/1824/1902), the Rashidis, the Trucial States
  (1820) and Aden (1839). States hold their oases, coasts and valleys
  (`held-land/western-asia.yaml`): al-Hasa (`SA-04~hasa`), Najd
  (`SA-01~najd`, with the Summan, `SA-04~north`), Najran, Wadi Hadramawt,
  the Mahra coast and Socotra, Dhofar and the Wusta coast, the oases of
  Abu Dhabi (`AE-AZ!`), the Euphrates (`IQ-AN~euphrates`) and Homs and
  Palmyra (`SY-HI~homs`). The deserts between them are `none`, with heat
  marks for the Al Murrah, the Anizah and the Harasis, until the agreements
  that divided them: Uqair for the Iraqi desert (1922), the French camel
  companies for the Syrian steppe (1922), the end of the Imamate for the
  Omani interior and Dhofar (1955), South Yemen's independence (1967) and
  the Treaty of Jeddah for the Empty Quarter (1974). The Dasht-e Kavir
  (`IR-12~kavir`, `IR-04~kavir`) is `none` until the Safavids (1503).
- **South Asia.** In 800 the Pratiharas, Palas and Rashtrakutas contend for
  the north, the Pallavas, Pandyas and Chera Perumals share the south, the
  Abbasids hold Sind and the Hindu Shahis (`kabul-shahis`) Gandhara. Then the
  Cholas (848–1258), the Western Chalukyas (973), the Rajput kingdoms, the
  Ghaznavids and Ghurids, the Delhi Sultanate (1206), the regional sultanates
  and Vijayanagara (1336), the Mughals (1526), the Deccan sultanates, the
  Marathas (1674; Scindia and Holkar as `gwalior-state` and `indore-state` from
  1761), the successor states of the 1700s, and the East India Company
  (`british-india`, Crown rule from 1858). Princely states that kept their
  dynasty to 1947 (Mewar, Marwar, Jaipur, Bikaner, Jaisalmer, Bundi, Cutch,
  Kathiawar, Orchha, Rewa, Bhopal, Hyderabad, Mysore, Travancore, Cochin,
  Bahawalpur, Kalat, Jammu and Kashmir) stay coloured as such; smaller ones fall
  inside the British atoms. Groupings without one capital are `hill-states`
  (Nepal), `punjab-hill-states` (western Himalaya), `kathiawar`, `gonds` and
  `sikh-misls`. Hill and forest peoples of the north-east, the Kirat hills, the
  Thar and Kutch are `none` until a polity takes them; the Nagas, the Mizo,
  the Khasi and Garo (who lose the Khasi hills, `IN-ML!`, in January 1833,
  the Jaintia hills, `IN-ML~jaintia`, in March 1835 and the Garo hills,
  `IN-ML~garo`, in February 1873), the peoples north of the Brahmaputra and the
  Andamanese have heat marks (`peoples/south-asia.yaml`), drawn only on
  land no polity holds: the Nagas, for example, keep to the Naga Hills, and
  their villages in the hills of Manipur (from 1467) and on the Burmese
  side have no heat mark. The exception is the British, then Indian, fill
  of the McMahon Line (1914), agreed over land the peoples north of the
  Brahmaputra still held, which carries their heat mark until the North-East
  Frontier Agency (1951). Dakshina Kosala has two moon-descended dynasties
  with a gap between them: the Panduvamshis (`panduvamshis`) hold
  Chhattisgarh from about 620 to about 790, and the Somavamshis
  (`somavamshis`) western Odisha (`IN-OR~kosala`, Kosala) from about 882
  and coastal Odisha (`IN-OR!`) from about 940; Chhattisgarh is `none`
  between them until the Kalachuris of Ratanpur (about 1000), and Kosala is
  `none` from about 350 until the Somavamshis, since the kingdoms of the
  coast did not hold it. Before 800 the Abhiras (until about 150), the
  forest peoples of central India and the Vedda (until about 161 BCE, when
  Dutugamunu ruled all Sri Lanka) lose land range by range as kingdoms take
  it, and the forest peoples take it back when an empire falls and leaves
  it without an owner (`peoples/south-asia-ancient.yaml`). The groupings of
  hill rajas and Gond kingdoms stay polities: each raja ruled his valley. Sri Lanka: Anuradhapura
  and its successors (`sinhala`, from 1412 Kotte), Jaffna, Kandy (1469), the
  Portuguese, the Dutch (1656/58) and the British (1795/1815). The Maldives
  are `none` until 851, when Sulayman's account first records a ruler there.
  Remainders of split provinces are written with `!` (`IN-MP!` is Gondwana, `IN-UP!` Awadh,
  `IN-MH!` Desh, `IN-KA!` Mysore, `IN-KL!` Travancore, `IN-RJ!` Dhundhar).
- **East Asia and Siberia.** In 800 Tang China has lost the north-west to the
  Tibetan Empire; the Uyghur Khaganate rules Mongolia, Balhae Manchuria and
  Nanzhao (`dali`) Yunnan. Then the Five Dynasties (one id, `five-dynasties`,
  with the dynasty names as earlier names) and Ten Kingdoms, the Song (`song`,
  Southern Song from 1127), the Liao, Western Xia and Jurchen Jin, the Mongols
  (`mongol-empire` until Ariq Böke surrenders in 1264, then `yuan`), the Ming,
  the Northern Yuan, Oirats, Khalkha and Dzungars, the Qing (`qing`, Later Jin
  until 1636), the Republic (`roc`, which keeps Taiwan after 1949) and the
  People’s Republic (`china`). Tibet is one id throughout (`tibet`, labelled as
  under the Yuan and as a Qing protectorate); Amdo and Kham fall to
  `tibetan-chiefdoms` between empires (kept as a state: its lords ruled
  their valleys). The Tarim has Qocho, Khotan, the
  Karakhanids, Qara Khitai, the Chagatayids, Moghulistan, Yarkent, Turfan,
  Yettishar (1865–1877) and Russia in Ili (1871–1882). Taiwan: unruled (`none`, with a
  heat mark for its peoples until 1915), Dutch Formosa, the Spanish north, Tungning, the Qing (west 1683, Yilan 1812,
  mountains and east 1875), Japan and the ROC; the heat mark leaves the
  plains as the Dutch, the Spanish and the Qing take them, keeps the
  mountains where the county atoms of these polities reach into them, and
  from 1895 stays over the mountains and the east coast under Japan's fill
  (Shimonoseki). Leased territories (Hong Kong in
  three steps, Macau, Kwantung, Kiautschou, Weihaiwei, Guangzhouwan) have their
  own splits. Siberia is `none` with heat marks for its peoples
  (`peoples/east-asia.yaml`: the Khanty and Mansi, Nenets, Evenks and Evens,
  Sakha, Yukaghirs, Chukchi, Koryaks, Itelmens and Nivkh) and goes to Russia
  fort by fort (1586–1778), a fort's whole atom counting as held from the
  fort's date, except Yakutia (`held-land/east-asia.yaml`): Russia holds the
  Lena valley from the Lena fort (`RU-SA~lena`, 1632), the Sakha country
  once it put down their rising (`RU-SA~sakha`, 1642), and the rest with the
  forts of the Yana, the Indigirka and the Kolyma (about 1650). Each heat
  mark gives way as the forts take its land. The Amur and Primorye go to
  Russia in 1858 and 1860. The
  Jurchens are a heat mark too, between Balhae and the Jin (926–1115, over
  the Liao fill of Heilongjiang, where the wild Jurchens were subject in name
  only) and between the Yuan and the Later Jin (1387–1643). Puppet states on the base map: Manchukuo,
  Mengjiang, the Far Eastern Republic, Tuva. Remainders: `CN-HE!` is southern
  Hebei, `CN-SX!` central Shanxi, `CN-SN!` Guanzhong, `CN-GS!` Lanzhou and
  Gannan, `CN-NM!` central Inner Mongolia, `CN-LN!` Liaodong, `CN-JS!` and
  `CN-AH!` the land south of the Yangtze, `CN-FJ!` north-western Fujian,
  `CN-SC!` the Sichuan basin, `CN-XJ!` the northern Tarim, `CN-XZ!` Ü-Tsang,
  `CN-QH!` Qinghai without Xining, `RU-KHA!` the Okhotsk coast, `RU-SA!`
  Yakutia without the Lena valley and the Sakha country.
- **Korea and Japan** (`korea-japan.yaml`). Korea: `silla`, Later Baekje
  and Taebong (892–936), `goryeo`, `joseon` (the Korean Empire from 1897),
  `tamna` (Jeju, until 1105), with Balhae, the Jurchens, the Jin, Eastern Xia
  and the Mongols in the north until Goryeo and Joseon reach the Yalu and the
  Tumen (1369–1449), and the lands the Mongols ruled directly (Ssangseong
  1258–1356, Dongnyeong 1270–1290, Jeju 1273–1294). After 1945 the American
  and Soviet military governments (`usamgik`, `soviet-civil-administration`),
  then `south-korea` and `north-korea`; the front lines of the Korean War are
  areas, and the base map changes at the armistice (`KR-41~n38`, `KR-42~n38`,
  `KP-05~s38`, `KP-06~s38`). Japan is one polity throughout (`japan`; rival
  courts, daimyo and rebels are areas). The Emishi in the north of Tōhoku
  (giving way prefecture by prefecture as the court's forts move north:
  Miyagi about 650, Yamagata 712, Akita 733, Iwate 802, Aomori about 1100)
  and the Ainu in Hokkaido (Matsumae from 1604, the rest from 1799),
  southern Sakhalin and the Kurils (south of Urup from 1711, when Urup is
  drawn with Russia's northern Kurils) are heat marks over unruled land. `sanzan` and `ryukyu` hold the Ryukyu Islands until 1879,
  and `uscar` holds them in 1946–1972. Russia takes the
  northern Kurils in 1711 and northern Sakhalin in 1853; then the treaties of
  1855, 1875 and 1905 and the Soviet annexation of 1946 (`RU-SAK~karafuto`, `RU-SAK~skurils`, `RU-SAK~nkurils`; `RU-SAK!` is
  northern Sakhalin). Remainders: `JP-01!` is Hokkaido without the Matsumae
  tip, `JP-47!` Okinawa Island, `KP-08!` South Hamgyong north of Yonghung
  (`KP-08~yonghung`, the old Hwaju).
- **Southeast Asia before 800** (`southeast-asia-before-800.yaml`). A polity
  holds land from the first source that shows it there, and the owners of
  799 carry on into `southeast-asia.yaml`: the Pyu city-states (Beikthano
  about 180 BCE, Halin about 70, Sri Ksetra about 300), Nanyue (179 BCE) and
  the Chinese dynasties in the Red River delta, Funan (about 50) until Chenla
  (`cambodia`, about 550) subdues it (about 627), Langkasuka near Pattani
  (about 100), Linyi (`champa`, 192; Rinan 248, the south 757), Waithali in
  Arakan (about 370), Tarumanagara (about 450 to about 690), Dvaravati (about
  600), Kalingga (about 640), Hariphunchai (by the chronicles, about 663),
  Melayu (671), Srivijaya (682; Jambi and Bangka 686, the Strait about 690,
  the isthmus 775) and Mataram (`medang`, 732). Later sources move other
  polities off 800: the Mon kingdom of Lower Burma (`ramanya`) starts about
  825, East Java joins Mataram in 902, Bali's kings start in 914, Sunda in 932
  and the Timorese kingdoms in 1522 (Pigafetta).
- **Southeast Asia** (`southeast-asia.yaml`). The Tai have a heat mark
  that follows their move south from the borderlands of Guangxi (about 700)
  to the Mekong, the Shan plateau and the Nan and upper Yom valleys, until
  their own states took the land (Lan Xang, 1353); their stages also reach
  Sukhothai and Assam. Burma: `pyu` and `ramanya`
  (the Mon), `pagan` (849, Lower Burma 1057), and after 1287 `pinya`
  (Myinsaing until 1313), `sagaing`, `ava` (1364), `hanthawaddy` (the Mon
  kingdom of Lower Burma, again 1740–1757), `prome` (1482–1542), `toungoo`
  (1510–1752), `konbaung` (1752), `shan-states` (in Kachin State only the
  valleys of Mogaung and Bhamo, `MM-11~valley`, with heat marks for the
  Kachin in the hills, from the Ming chief's office of Cha-shan (1410) in
  the east and, from 1824, the Hukawng in the west and the hills around the
  valleys, and for the Chin from about 1400) and `karenni`; `arakan`
  until 1785. British Burma comes in three steps (1826, 1852, 1886) as
  `british-india`, with the Kachin hills south of the Mali–Nmai confluence
  (`MM-11~hills`) only from the Kachin Hill Tribes Regulation of 1895; the
  hills north of it (`MM-11!`) stay `none`, with the Kachin mark, until
  `british-burma` (1937), and the mark also stays over the Kachin's edge of
  the Patkai south of the McMahon Line (1914); then `myanmar` (1948).
  Thailand: `dvaravati`, `haripunchai`, `lavo`, `sukhothai`, `lan-na`
  (Burmese 1558–1596, 1614–1727 and 1763–1775, a Siamese vassal until 1899),
  `ayutthaya` (1351–1767), `tambralinga`, `pattani` (until 1902), then
  `thailand` (Thonburi from 1767). Laos: `lan-xang` (1353–1707),
  `luang-prabang`, `vientiane` (until 1828), `champasak` (1713) and
  `muang-phuan`, then `laos` (1946). Cambodia is `cambodia` throughout
  (named Chenla and the Khmer Empire), with the north-west Siamese in
  1795–1907 and Melou Prey in 1814–1904. Vietnam: `tang`, `jinghai` (905),
  `dai-viet` (939; Ming Jiaozhi 1407–1427), `mac` (1527–1592, Cao Bằng until
  1677), `nguyen` (the Nguyễn lords from about 1600, the empire from 1802),
  `tay-son` (1773–1802) and `champa`, which loses land in 1069, 1306, 1402,
  1471, 1611, 1653 and 1832; the Mekong delta passes from Cambodia in
  1698–1757; the Central Highlands are `none` until Siam cedes them to
  France in 1893, with heat marks for the Jarai (from the Phủ biên tạp lục
  of 1776, as the Fire and Water Kings), the Ede (1841) and the Bahnar
  (1849) that stay over the French fill until France rules them directly:
  from Kon Tum in 1898, and in the new province of Darlac from 1904 for the
  Ede.
  `french-indochina` is Cochinchina (1862, 1867), the Lao left bank (1893),
  Tonkin (1897) and the Highlands, and Annam as well once the Nguyễn monarchy
  ends in 1945 (the Viet Minh zones are areas). `south-vietnam` (the State of
  Vietnam) has the whole country from 1949, `north-vietnam` the north from
  the Geneva line of 1954 (Quảng Bình north, Quảng Trị south); then
  `republic-of-south-vietnam` (1975–1976) and `vietnam`. Malay world:
  `srivijaya-empire`, `melayu`, `kedah`, `malacca` (about 1400–1511),
  `johor`, `perak`, `pahang`, `selangor`, `negeri-sembilan`,
  `terengganu`, `kelantan` and `perlis`; Portuguese, Dutch and British
  Malacca, Penang (1786) and Singapore (1824), `straits-settlements` (1826),
  `federated-malay-states` (1895), `malayan-union` (1946), `malaysia`
  (Federation of Malaya 1948, Malaysia 1963) and `singapore`. Borneo:
  `brunei` (on the Rajang and the Baram only the coasts,
  `MY-13~rajang~coast` and `MY-13~baram~coast`), Brooke `sarawak` in five
  steps (1841–1890), with the Kayan country of the Rajang
  (`MY-13~rajang~kayan`) from about 1885 and the Baram above Marudi
  (`MY-13~baram!`) from about 1891, `north-borneo` (1881, with the Dusun
  interior `MY-12~dusun` from 1900 and the Murut hills `MY-12~murut` from
  1915) and Labuan. Indonesia: Sumatra
  (`pagaruyung`, `pasai`, `aceh`, `aru`, `deli`, `siak`, `jambi`,
  `palembang`), Java (`medang`,
  `sunda`, `kediri`, `singhasari`, `majapahit`, `demak`, `pajang`,
  `surabaya`, `mataram-sultanate`, `yogyakarta` and `surakarta` from 1755,
  `banten`, `cirebon`, `blambangan`), `bali`, `bima`, `tanjungpura`,
  `pontianak`, `banjar`, `kutai`, `gowa`, `bone`, `luwu`, `buton`,
  `ternate`, `tidore`, `riau-lingga` and `timorese-kingdoms`. The
  sultanates of Borneo hold their coasts and lower rivers (`ID-KI~coast`,
  `ID-KT~coast`, `ID-KB~coast`, `MY-12~coast`;
  `held-land/southeast-asia.yaml`), and so do the Dutch until they reach
  the interior in about 1906; the Batak highlands (`ID-SU~batak`) are
  `none` until 1907. Western New Guinea is `none` but for the Dutch posts
  (`ID-PB~coast` 1898, `ID-PA~coast` 1902) until UNTEA and Indonesia take
  the whole of it (1962–1963); 141° E is a dashed colonial line
  (`treaty-lines/southeast-asia.yaml`). The heat marks of the islands
  (`peoples/southeast-asia.yaml`) start at the first record that names each
  people, dated by when it was written where the text gives a date: the
  Batak about 1444 (Conti), the Papuans of western New Guinea about 1512
  (over the west outside the Dutch posts until UNTEA, 1962), the Ngaju
  (Biaju) about 1617, the Kadazan-Dusun 1763 (Dalrymple's Idaan; until
  Tambunan, 1900), the Murut 1775 (Forrest; until the Rundum rising, 1915),
  the upper Kapuas and upper Mahakam as the Dayak 1780 (without the Ot
  Danum's land from 1853), the Toraja of central Sulawesi 1817 (Raffles),
  the Kayan 1824 (the Singapore Chronicle; on the Rajang until about 1885,
  on the Baram until about 1891), the Ot Danum 1853 and the Kenyah 1863
  (Charles Brooke; the Apo Kayan is theirs from then). Other land in inner
  Borneo has no mark. The Sarawak cessions and the North Borneo grants
  were not lines between two states: Brunei and Sulu handed over their own
  lands, and they held only the coasts and lower rivers, so, like a claim
  handed over without limits, they pass on no land the peoples still held.
  The Rajah and the company get those interiors (the Dusun, Murut and Kayan
  country, and the Baram above Marudi, `MY-13~baram~marudi`) when they ruled
  them, and the marks need no exception; the eastern interior of North
  Borneo (`MY-12!`), where no people has a mark, goes with the charter of
  1881. `MY-12~west`, Brunei's west coast of North Borneo, reaches
  inland only to the crest of the Crocker Range, so Tambunan and Keningau
  lie in `MY-12~dusun`.
  The VOC and the Dutch East Indies (`dutch-east-indies`)
  take the islands piece by piece from 1605 to 1911, with British Java in
  1811–1816; `indonesia` from 1949-12-27, `netherlands-new-guinea` and
  `untea` (1962–1963). Timor: `timorese-kingdoms` (1522, when Pigafetta
  records its kings), `portuguese-timor` (1702), Indonesia (1976–1999),
  `untaet`, `timor-leste` (2002). Philippines: the barangays and towns,
  each under its own datu, fail the state test, so the islands are `none`
  until a sultanate or Spain takes them, with heat marks for the Tagalogs
  (from the Laguna Copperplate Inscription of 900 until Spanish Manila,
  1571), the Visayans (from Magellan's arrival in 1521 until 1574), the
  Igorot (1591), the Subanen (1654), the Manobo (1667) and the Mandaya
  (1738, as the Tagabaloyes); the other upland peoples of Mindanao have no
  mark. `barangay-polities` is a war side only. Then
  `sulu` (until 1904), `maguindanao` (until 1861),
  `lanao` (until 1895), `spanish-east-indies` (1565–1899), the United States
  and `philippines` (1946). Remainders: `MM-02!` is Pegu and Tharrawaddy,
  `MM-03!` Magway north of Thayet, `MM-05!` Mergui and Tenasserim, `MM-13!`
  and `MM-15!` the land east of the Salween, `MM-17!` the Shan plateau west
  of the Salween, `MY-12!` the interior of eastern Sabah, with the head of Marudu Bay (Kota Marudu), `MY-13!` the Batang
  Lupar and Saribas, `ID-AC!` Aceh without Pasai, `ID-JB!` West Java without
  Cirebon, `ID-JT!` the north coast of Central Java, `ID-JI!` the Brantas
  valley and Surabaya, `ID-BA!` southern Bali, `ID-NB!` Lombok, `ID-NT!` the
  islands of East Nusa Tenggara without West Timor, `ID-SN!` Gowa and the
  west coast, `ID-MU!` Ternate and western Halmahera. Philippine cities and
  Vientiane Province have their own atoms (`PHL-…`, `LAO-3284`).
- **North Africa, the Sahel and the Horn** (`north-africa-horn.yaml`).
  Maghreb: `idrisids` (to 974), `nekor`, `barghawata`, `midrarids`,
  `rustamids` (to 909), `aghlabids` (9 July 800–909), the `fatimid` west
  (909–972), `zirids` (972–1148), `hammadids` (1015–1152), `zenata` emirs,
  then `almoravid-dynasty` (1054–1147) and `almohad-caliphate` (1140–1269);
  `hafsids` (1229–1574), `zayyanids` (1236–1554) and `marinids`
  (1244–1472), `wattasids` (1472–1554), with `hintata` in Marrakesh (1472–1525), and `morocco` (the Saadian
  Sultanate from 1510, the Alaouites from 1659). The Ottoman west is
  `algiers-regency` (1516–1830; Constantine until 1837), `tunisia` (1574)
  and Tripoli as `ottoman`, except under the Karamanli (`libya`,
  1711–1835); the Fezzan is `banu-khattab` (about 918–1176) and `fezzan`
  (1550–1812). Castile takes Oran (1509) and Bougie (1510), which pass to
  `spain` in 1516 (Oran until 1708 and again 1732–1792, Bougie until 1555);
  Tripoli is `sicily` (1510–1530), as are the Norman coast (1135–1160) and
  Djerba (1284–1335); Portugal Tangier (1471–1661) and the Doukkala coast; England Tangier
  (1661–1684); the Knights Tripoli (1530–1551). `french-algeria` comes in
  steps from 1830 to 1934. Morocco keeps its polity under the French
  protectorate, with `spanish-morocco` (1912–1956), `tangier` (1925–1956),
  Ifni (Spain 1934–1969), `spanish-sahara` (the Río de Oro 1884, Tarfaya and
  the Saguia el-Hamra 1912; Tarfaya to Morocco in 1958) and `western-sahara`
  (1976). `libya-it` (1912), then `british-military-administration` and
  `french-fezzan` (1947) and `libya` (Cyrenaica 1949, the kingdom 1951).
  Sahel: `ghana-empire`, `sosso` (about 1203), `mali-empire` (about
  1235–1670), `songhai` (Gao from about 872, when al-Ya‘qubi first
  describes it as a kingdom, the empire from 1464, Dendi after 1591),
  `pashalik-timbuktu` (1591), `kanem-bornu` (Kanem from al-Ya‘qubi, about
  872, between Lake Chad and the Bahr el Ghazal; Bornu after 1380), `bulala`,
  `baguirmi` (1522), `wadai` (1635), `rabih` (1893–1900), `agadez`,
  `damagaram`, `mossi-states`, `liptako`, `bamana-empire` (1712), `kaarta`
  (1753), `massina` (1818), `toucouleur-empire` (1855), `kenedougou`,
  `trarza`, `brakna` and `adrar-emirate`; then `french-west-africa` (from
  1883) and `french-equatorial-africa` (from 1900), and independence in
  1960. Sudan: `makuria` (to about 1365), `alwa` (to about 1504), `funj`,
  `darfur` (about 1650–1874 and 1898–1916), `taqali`, `shilluk`, `egypt`
  (1820–1885, and Dongola and Berber again in 1896–1898), `mahdist-state`
  (1885–1898), `belgian-congo` in the Lado Enclave (1897–1910), `masalit`
  (1916–1922), `anglo-egyptian-sudan`,
  `sudan` (1956) and `south-sudan` (2011). The Horn: `aksum`, `zagwe`
  (about 1137), `ethiopia` (1270), `ifat`, `adal` (about 1415–1577),
  `aussa` (1577), `harar` (1647), `kaffa`, `shewa` (about 1682; Menelik's
  kingdom 1865–1889), the Oromo lands as `none` from the 1570s, `ajuran`,
  `geledi`, `isaaq`, `majeerteen` and `hobyo`; the Ottomans and Egypt on the
  coast; `italian-eritrea` (1882), `italian-somaliland` (1892; the trust
  territory 1950–1960), `british-somaliland` (1884), `french-somaliland`
  (1884), `italian-east-africa` (1936), British administration (1941–1952),
  `eritrea` (federated 1952, annexed 1962, independent from 1991),
  `somalia` (1960), `djibouti` (1977) and `somaliland` (1960 and 1991).
  Splits (`99d-north-africa-horn.geojson`): `MA-01~tangier`, `MA-03~rif`,
  `MA-04~nador` (Melilla's hinterland), `MA-06~tafilalet`, `MA-13~ifni`,
  `MA-14~tarfaya` and `MA-15~tarfaya` (the Tarfaya Strip, Draa to 27°40′ N),
  `MA-14~semara`, `ET-AM~shewa` (North Shewa), `ET-OR~shewa`,
  `ET-OR~hararghe`, `ET-OR~borena`, `ET-SN~kaffa` and `ET-AF~south` (Aussa).
  In the Sahara the states before the colonial conquest hold only their
  valleys and oases (`held-land/africa.yaml`): Egypt the Nile, Matrouh's
  coast and Siwa (`EG-MT~coast`) and the Western Desert oases with their roads
  (`EG-WAD~oases`), the Red Sea coast to Quseir (`EG-BA~coast`); the Sudanese
  Nile (`SD-NO~nile`, `SD-NR~nile`), Suakin (`SD-RS~suakin`), Darfur
  (`SD-DN~darfur`) and Kordofan (`SD-KN~kordofan`); the Fezzan
  (`LY-MQ~fezzan`), the coast of Ajdabiya and Butnan (`LY-AJ~coast`,
  `LY-BU~coast`); the Tunisian ksour (`TN-83~ksour`), Ouargla
  (`DZ-30~oases`), the Tuat (`DZ-01~tuat`) and the Saoura
  (`DZ-08~saoura`); the Niger bend and Gao (`ML-6~niger`, `ML-7~niger`),
  the Hodh (`MR-01~hodh`), the Adrar (`MR-07~adrar`), Trarza
  (`MR-06~trarza`), the Aïr (`NE-1~air`), Bornu's and Damagaram's south
  (`NE-2~south`, `NE-7~south`), Kanem (`TD-KA~kanem`) and Fitri
  (`TD-BA~fitri`). The open desert is `none`, with heat marks for the
  Tuareg, Reguibat, Tubu, Beja, Zaghawa and Kababish, until a colony
  occupies the main post of the region or a treaty with a state fixes its
  border (Egypt–Sudan 1899, Tunisia–Tripolitania 1910, Egypt–Libya 1925).
  The Banu Hilal and Banu Sulaym have a heat mark from 1051, after their
  move west (1050), on the steppe no dynasty held, in Cyrenaica until 1640.
  Italian Libya is the coast from 1912, falls back to Tripoli, Homs, Zuwara
  and the Cyrenaican coast in 1915 (the Senussi hold Ajdabiya), and grows
  again from 1922 to Kufra in 1931. Spain holds only Villa Cisneros and the
  Río de Oro coast until Cape Juby (1916) and the interior (1934); the
  Franco-Spanish lines of 1900–1912 are dashed until then.
  Natural Earth's Eritrean codes are mixed up: `ER-DU` is Northern Red Sea
  (Massawa), `ER-AN` Maekel (Asmara), `ER-MA` Debub, `ER-SK` Anseba (Keren);
  the names in atoms.json are right.
- **Africa south of the Sahara** (`africa-south.yaml`). African states keep
  their polity until they are conquered, annexed or absorbed into a colony's
  administration (not when they sign a protectorate treaty); Zanzibar,
  Lesotho and Eswatini stay apart. Land that no state ruled passes to a
  colony only as the colony governs it: its fill grows from the coast and
  the stations, district by district, and the lines the colonial powers
  agreed between themselves are dashed (`treaty-lines/africa.yaml`) until
  both sides held up to them. Stateless peoples are `none`, with heat marks.
  The archaeological cultures of `peoples/africa-ancient.yaml` carry on past
  800 to the end their sources give, or until a polity took their land: the
  Tana tradition to about 900, the first settlers of Madagascar, the early
  Khoe herders and Gokomere and Ziwa to about 1000, Kalundu to the end of the
  Early Iron Age in KwaZulu-Natal (about 1030) and to Mapungubwe (1075),
  Nkope to about 1200, the Bura culture to about 1300, the Senegambian stone
  circles to Mali (1250) and on the Saloum side to about 1430, Djenné-Djenno
  to Mali (1325) and the Sao to Mandara (about 1500) and Baguirmi (1522); the
  Bantu-speaking farmers of the forest end with the expansion, about 500.
  Peoples that migrated draw each dated stage (`moves`), among them the Oromo
  by the gadaa periods Bahrey recorded (1554–1594), the Luo up the Nile to
  Nyanza (about 1450–1800), the Ngoni from Zululand across the Zambezi to
  Lake Malawi and, after their split in 1848, to Mzimba, Songea and Chipata
  (1819 to about 1870), and the Maasai, Fang, Chokwe, Yao and Somali.
  Central Africa: the Congo Free State holds the stations along the Congo
  (`CD-*~river`) from 1885, Lusambo from 1890, the Équateur and the Kwango
  from 1893, Maniema (the Swahili-Arab `congo-arabs`, about 1870–1893) and
  the east from 1893–1894; the French Congo grows from Brazza's posts (1885)
  and Bangui (1889) to the concessions of 1899; Kamerun from the coast by
  Victoria (1887), Yaoundé (1889), the south-east (1898) and Bamenda (1901);
  Spain holds only the coast of Río Muni until 1927. East Africa: German
  East Africa holds the coast from 1890 and grows by its stations (the
  caravan road 1891, Tabora, Moshi and Mwanza 1893, Lake Tanganyika 1896,
  the south 1897–1899, the north by 1900); the East Africa Protectorate
  holds the coast and Ukambani from 1895, Kikuyu country (`KE-200`) from
  Fort Hall (1900), the south of the Rift from 1902
  (`KE-700~south`, Ugandan before), the Nandi hills
  (`KE-700~south~nandi`) only when the Nandi were in their reserve
  (1906-02-18), the Northern Frontier District from 1909
  and Turkana from 1920; Uganda grows by district (Bunyoro, Ankole and
  Busoga 1896, Bukedi 1902, Lango and Acholi 1911, Karamoja 1921), and
  Nyasaland from the Shire Highlands (1891) to the north (1904). Southern
  Africa: German South West Africa grows from Lüderitz (`NA-KA~luderitz`,
  1884) by Windhoek (1890), the Nama south (1894), Herero country (1896)
  and Outjo (1897); Angola reaches the Cubango (1915), Moxico (1917) and
  Lunda (about 1921); Mozambique holds Manica and Sofala from 1891, the
  Gaza lands from 1895, Niassa from 1912, the Makua hinterland from 1913 and
  the Makonde plateau from 1920; Northern Rhodesia grows from Fort Jameson
  (1898) to the north-west (1909). The Lozi hold Bulozi (`ZM-01~bulozi`) and
  eastern Caprivi (`NA-CA~east`), the Tswana kings their own lands
  (`BW-NW~ngami`, `BW-CE~ngwato`, `BW-KW~kwena`); the Kalahari stays `none`
  until the crown lands of 1899, and the land north of the Orange
  (`ZA-NC~kalahari`) until British Bechuanaland (1885). West Africa: the
  Ivory Coast holds its coast from 1893, the Baoulé centre from 1911 and the
  western forest from 1915; French Guinea its forest region from 1912;
  Portuguese Guinea only its posts until Gabú and Bafatá (1903) and the
  mainland (1915); the Lobi lands from 1901; in Nigeria the Oil Rivers
  hold the coast from 1885, the Igbo lands follow the Aro Expedition (1902)
  and the Tiv and the Jos plateau 1906, while the Royal Niger Company holds
  only what it conquered (Bida and Ilorin, 1897). Liberia, an independent
  state, fills the limits of its treaties (1885, 1892), with heat marks.
  The Horn: Ifat holds only the Somali coast (`SOL+00?~coast`), Adal and the
  Isaaq the coast and the Isaaq plateau (`SOL+00?~isaaq`); British
  Somaliland holds those until the fall of the Dervish state (1920), when it
  takes the Haud and the east; Kenya holds only Kismayu (`SO-JH~kismayu`)
  in Jubaland until 1909; the Majeerteen hold Bari but not the Nugal.
  Ethiopia, an independent state, fills the Ogaden from its treaties of
  1897, with heat marks for the Somali clans and, from the 1500s, the
  Oromo, whose heat mark leaves each land as Menelik of Shewa conquers it
  (Harar 1887, the Rift 1894, the Borana and Kaffa 1897, Benishangul
  1898). West Africa: `takrur`, `jolof` (1350; `cayor`,
  `baol`, `waalo`, `sine` and `saloum` from 1549), `futa-toro` (the
  Denianke kingdom from about 1512, the imamate from 1776), `bundu`,
  `kaabu`, `fuladu`, `futa-jallon` (1725), `wassoulou-empire` (Samori,
  1878–1898), `kong-empire`, `gyaman`, `bono`, `dagbon`, `mamprugu`,
  `gonja`, `akwamu` (to 1730), `akyem` (1730–1742), `denkyira` (to 1701),
  `asante` (1701–1902), `fante`, `allada` and `whydah` (to 1724 and 1727),
  `dahomey`, `porto-novo`, `borgu`, the Hausa kingdoms (`kano`, `katsina`,
  `zazzau`, `zamfara`, `gobir`, `kebbi`), `sokoto-caliphate` (1808–1903),
  `benin-kingdom` (to 1897), `igala`, `nupe`, `oyo`, `ijebu`, `egba`,
  `ibadan`, `mandara` and `bamum`. Central Africa: `kongo` (to 1914), `tio`,
  `ndongo` (to 1671), `matamba`, `kasanje` (about 1620–1910), `loango`, `ovimbundu`, `luba`, `lunda`,
  `kazembe`, `kuba`, `yeke` (1856–1891) and `dar-al-kuti` (1830–1911). East
  Africa: `kilwa`, `mombasa` (the Mazrui 1746–1837), `malindi`, `pate`,
  `oman` on the coast from 1698 and `zanzibar` from 1856, `karagwe`,
  `bunyoro`, `buganda`, `ankole`, `toro`, `rwanda`, `burundi`, `hehe`, and
  in Madagascar `merina`, `sakalava` and `betsimisaraka`; the
  `comoro-sultanates` until 1912. Southern Africa:
  `mapungubwe` (about 1075–1220), `great-zimbabwe` (to about 1450),
  `mutapa`, `torwa`, `rozvi` (1684–1834), `maravi`, `barotse` and `kololo`
  (1840–1864), `gaza-empire` (1825–1895), `ndebele-kingdom`,
  `zulu-kingdom` (1819–1879), `xhosa`, `pedi`, `tswana`, `ovambo`,
  `bemba` (about 1800–1899), `lesotho` and `eswatini`; the Boer republics
  `natalia`, `transvaal`, `orange-free-state` and `new-republic`, and `griqualand-west`. European colonies are their
  own polities: `cape-colony` (1652; Dutch, Batavian and British under its
  names), `natal`, `british-bechuanaland`, `rhodesia-bsac`, `lagos-colony`,
  `niger-coast-protectorate`, `royal-niger-company`, `northern-nigeria`,
  `southern-nigeria`, `french-senegal`, `french-guinea`,
  `french-ivory-coast` and `french-dahomey` (until `french-west-africa`
  takes them over in 1895–1899), `togoland`, `kamerun`,
  `german-east-africa` and `german-south-west-africa` (to 1920), the
  mandates `british-togoland`, `british-cameroons`, `ruanda-urundi`,
  `tanzania` (Tanganyika) and `namibia` (South West Africa), and
  `rhodesia-nyasaland` (1953–1963). The other modern states carry their
  colonial names (`ghana` is the Gold Coast, `zambia` Northern Rhodesia,
  `malawi` Nyasaland, `belgian-congo` the Congo Free State to 1908).
  Portugal's colonies are `angola`, `mozambique`, `guinea-bissau`,
  `cabo-verde` and `sao-tome-and-principe` from their first posts. The
  Dutch hold Luanda and Benguela in 1641–1648; Mauritius is Dutch,
  then French (1715) and British (1810). Not shown: Northern Cameroons
  (joined to Nigeria in 1961), German Dagbon, Mayotte, and the tribute that
  one African state paid another. Splits
  (`99e-africa-south.geojson`): `KE-300~lamu`, `KE-300~malindi`,
  `KE-300~mombasa`, the Swahili coast of Tanzania (`TZ-25~coast`,
  `TZ-19~coast`, `TZ-12~coast`, `TZ-17~coast`) and Mozambique (`MZ-P`,
  `MZ-N`, `MZ-Q`, `MZ-S`, `MZ-I`, `MZ-G`, `MZ-L` `~coast`),
  `CD-KA~north` (Luba, east of about 24° E), `CD-KA~lunda` (the Lunda
  heartland west of it), `CD-KW~kuba`, `AO-MAL~kasanje` (the Baixa de
  Cassange), `ZA-EC~ciskei`, `ZA-EC~transkei`,
  `ZA-NL~zululand` (with `ZA-NL~zululand~vryheid`, the New Republic
  of 1884–1888), `ZA-FS~conquered` (the Conquered Territory of 1866),
  `ZA-NC~griqualand`, `ZA-NW~bechuanaland` (British
  Bechuanaland), `NA-ER~walvis`, `GH-NP~gonja`, `GH-NP~mamprugu` (`GH-NP!`
  is Dagbon), `GH-CP~fante`, `NG-OY~ibadan` (south of 7.62° N),
  `NG-OG~ijebu` and `BJ-AQ~whydah`. Neukamerun (1911–1920) is
  approximated by `CF-SE`, `CF-HS`, `CG-13` and `GA-9`.
- **North America and the Caribbean** (`north-america.yaml`; Hawaii is in
  `oceania.yaml`, Chiapas in `latin-america-north.yaml`). Mesoamerican
  states are on the map: `maya-city-states`, the Classic kingdoms of 799
  until their collapse (`calakmul` about 900, `coba` about 1000),
  `xochicalco` and `cacaxtla` (to about 900), `chichen-itza` (about
  900–1220), `mayapan` (to 1441), `maya-provinces`, `toltec-state` (Tula,
  about 950–1150), `zapotec-kingdoms`, `mixtec-kingdoms` (in the Mixteca
  from about 300 BCE), `tepanec` (about 1370–1428), `aztec-empire`
  (1428–1521), `tarascan-state` and `tlaxcala`. The Native nations north of
  Mexico fail the state test; they are heat marks in
  `content/peoples/north-america.yaml` and appear in the wars as areas. A
  heat mark leaves out a colony's held land from the date the colony holds
  it, and the land of these cessions from the date of the treaty: Fort
  Stanwix (1768), Phelps and Gorham (1788), Fort Clark (1808), St. Mary's
  (1818), the Caddo treaty (1835; a year later the mark leaves the
  United States, which they had promised to leave), the Dakota, Ojibwe, Pawnee,
  Chickasaw and Ute cessions, and Treaties 5 and 8. Over a fill from an agreed line it stays on top while
  the people held the land. Where a colony's fill is larger than the land it
  held, the mark still lies on it until the atom is split or the mark ends:
  Virginia (1607), Massachusetts (1620), Maryland (1631), Connecticut and
  Rhode Island (1633–1636), New Jersey (1630), New Sweden on the Delaware
  (1643), Pennsylvania (1681), North Carolina (1663), South Carolina (1670),
  Acadia (1605–1720), Newfoundland (1610), Chihuahua (1567), Sonora (1617),
  the mission coast of Alta California (held whole from 1769 though Monterey
  dates from 1770 and San Buenaventura from 1782) and the bay of San
  Francisco (from 1776, though Santa Clara dates from 1777 and San José from
  1797). In Rupert's Land and New Caledonia it lies on the fill until the
  post on the people's land: on the bay from 1670 until Moose Factory
  (1673), Fort Albany (1679), York Factory (1684) and Fort Severn (1689); on
  the Saskatchewan from 1774 until 1795, when with Fort Edmonton the posts
  line the river; and on the lower Fraser from 1821 until Fort Langley
  (1827). The
  cultures of `peoples/americas-ancient.yaml` carry on past 800 to their
  sourced ends: Old Bering Sea to about 900, Weeden Island to about 1000,
  Laurel to about 1050, Effigy Mounds and Coles Creek to about 1200,
  Chalchihuites to about 1250, and the Ostionoid to the Taíno (1000).
  The Spanish north follows the [border rules](#what-counts-as-a-border):
  until Adams–Onís (1821-02-22) New Spain holds only the land in
  `content/borders/held-land/north-america.yaml`, cut into atoms in
  `splits/99f-north-america.geojson`. These are the Rio Grande valley of
  New Mexico (`US-NM~riogrande`, 1598, lost 1680–1692), the El Paso valley
  (`US-TX~elpaso`, 1682), the Santa Cruz valley (`US-AZ~gadsden~pimeria`,
  1691), San Antonio and the Camino Real (`US-TX~east~bexar`, 1716), the
  California missions (`US-CA~missions` 1769, `US-CA~bay` 1776), the Baja
  missions (`MX-BCS!` 1697, `MX-BCN!` 1769, `~central` 1752), Pimería Alta
  (`MX-SON~alta`, 1687), northern Coahuila (`MX-COA~north`, 1689) and
  Pánuco (`MX-TAM~panuco`, 1523). The `~frontier` atoms of Sonora,
  Chihuahua, Coahuila and Durango (north of the line of presidios) and
  `MX-BCN~east` stay `none`. From 1821 the treaty limits fill whole. The
  Republic of Texas and the annexed state hold only `US-TX~east` (the
  settled east and centre) until Guadalupe Hidalgo (1848). In the east the
  same rule holds throughout the colonial era: New France is the St Lawrence valley
  (`CA-QC~south~valley`) and its posts (`~posts`, `US-NY~niagara`,
  `US-IL~bottom`, `US-MO~east`), Louisiana the lower Mississippi
  (`US-LA~lower`, `US-LA~florida~lower`, `US-MS~natchez`) and the Gulf posts
  (`US-MS~gulf~coast`, `US-AL~gulf~mobile`, `US-AL~toulouse`); Spanish Florida
  is St Augustine, Pensacola and the mission road (1633–1704); the English
  colonies hold their settled land, and the backcountry atoms (`US-VA~west`,
  `US-NC~west`, `US-SC~upcountry`, `US-MD~west`, `US-PA~west`,
  `US-NH~north`, and the rest of New York, Maine, West Virginia and Vermont)
  fill in 1763. The Peace of Paris (1763) agreed the Mississippi only
  between Britain and Spain, so it is a dashed colonial line (1763–1783):
  Britain takes over the French posts and Florida's towns, and the land
  between the Appalachians and the Mississippi is `none` until the Peace of
  Paris of 1783 gives the United States its borders. Spain gets back only
  the Floridas' towns in 1783; the Floridas fill whole with Pinckney's Treaty
  (1795). Saint-Lusson (1671) and La Salle (1682) are notes only. Kentucky
  County and the Washington District (1776) are claims without an agreed
  line, so the land west of the mountains stays `none` until 1783. Fontainebleau (1762), San Ildefonso (1800) and the Louisiana
  Purchase (1803) pass only the lower Mississippi and the posts around
  St. Louis; the state of Louisiana fills in 1812, and the rest of the
  Purchase once Adams–Onís closes its limits. In the north the Hudson's
  Bay Company holds only its posts on the bay (`CA-QC~jamesbay`,
  `CA-ON~bay`, `CA-MB~bay`) and its posts inland (`~saskatchewan` 1774,
  `CA-MB~redriver` 1812, and from the merger with the North West Company in
  1821 `~athabasca`, `CA-NT~mackenzie` and `CA-BC~newcaledonia`), and Russia
  its coastal posts (`US-AK~coast`). The Anglo-Russian Convention (1825) is a
  dashed colonial line; the sale of Alaska (1867-03-30) makes it a border
  with the United States, and from then on Alaska, British Columbia
  (`CA-BC!`, `CA-BC~north`) and the Company's lands are whole: Rupert's
  Land, the North-Western Territory and mainland Nunavut (`CA-NU~mainland`)
  are one fill, `ruperts-land`, named "Hudson's Bay Company Territories"
  from 1821; this avoids the 60th parallel and the Nunavut lines, which date
  from 1863–1999. The Province of Quebec holds Upper Canada
  (`CA-ON~south`) from 1783, when its border with the United States is
  agreed. The Arctic islands (`CA-NU!`, `CA-NT~islands`)
  are `none` until 1880. Quebec reaches the Hudson Bay watershed
  (`CA-QC~laurentian`) from the Quebec Act (1774). In Labrador only the
  coast (`CA-NL~labrador~coast`) is Newfoundland's until the Privy Council
  decision of 1927; the interior and the Quebec land beside the straight
  lines of that border (`CA-QC~labrador`, `CA-QC~south~labrador`) are
  `none` until then. Lands outside any claim, such as the Oregon Country of
  joint occupation (1818–1846), are `none`. Colonies: `new-spain` (with
  Spanish Florida and Louisiana 1762–1800), `new-france` (Canada, Acadia,
  the Great Lakes and Louisiana), `british-america` (the Thirteen Colonies,
  the Floridas 1763–1783 and the Indian reserve), `new-netherland`,
  `new-sweden`, `nova-scotia`, `new-brunswick`, `prince-edward-island`,
  `newfoundland`, `province-of-quebec`, `upper-canada`, `lower-canada`,
  `province-of-canada`, `ruperts-land`, `north-western-territory`,
  `vancouver-island`, `british-columbia` and `russian-america`. Rebel
  governments are war areas, not states; the Republic of Texas
  (1836–1845) is shown. Occupations are war areas too, except the American
  military government of Cuba (1899–1902). In the Caribbean, islands are
  shown under their owner's colonial polity (`spanish-west-indies`,
  `british-west-indies` — from 1983 the British Dependent, from 2002
  Overseas, Territories — `french-west-indies` until 1946,
  `netherlands-antilles` from 1845) and then as independent states;
  `dominican-republic` is Spanish Santo Domingo under its names, `cuba`
  the Captaincy General, `puerto-rico` the Spanish captaincy. Hispaniola:
  `saint-domingue` (Tortuga 1665, the west 1697, the whole island
  1795–1809), `haiti` (1804), `kingdom-of-haiti` (the north 1807–1820),
  Haitian rule of the east 1822–1844. Danish islands use `denmark-norway`
  and `denmark`, St Barthélemy `sweden` (1784–1878), Tobago `courland`
  (1654–1659), the islands of the Order of Saint John `malta`
  (1651–1665), and Bermuda `england` and `united-kingdom`. Splits
  (`99f-north-america.geojson`): `US-PA~delaware` (the Delaware valley,
  New Sweden and New Netherland), `US-MN~east` (the 1783 line),
  `US-MN~red` and `US-ND~red` (Rupert's Land until 1818), `US-MT~west`,
  `US-WY~west` (the Oregon Country), `US-WY~southwest`, `US-CO~west`,
  `US-CO~south`, `US-KS~southwest`, `US-OK~panhandle` (Spanish and Mexican
  under the 1819 line), `US-TX~nueces`, `US-NM~gadsden`, `US-AZ~gadsden`,
  `US-LA~florida` (the Florida Parishes), `US-MS~gulf`, `US-AL~gulf` (West
  Florida), `CA-QC~south` (the St Lawrence valley; the rest of Quebec is
  Rupert's Land), `CA-ON~south` (Upper Canada), `CA-NL~labrador`,
  `CA-NS~capebreton`, `CA-BC~island` and `MX-OAX~mixteca`.
- **Central and South America** (`latin-america-north.yaml` for Central
  America, Chiapas, Colombia, Venezuela, the Guianas and Ecuador;
  `latin-america-south.yaml` for the rest). Pre-Columbian states that held
  territory are shown: `wari` and `tiwanaku` (to about 1000), `sican`,
  `chimu`, `chincha`, `aymara-kingdoms`, `inca-empire` (the
  Kingdom of Cusco before 1438, then its stages of expansion), `muisca`
  (from about 1450, the first zipa and zaque the chroniclers name), the
  Classic Maya kingdoms of 799 until their collapse (`quirigua` about 810,
  `copan` about 830, `tikal` and `caracol` about 900, the rest of Petén and
  Belize as `maya-city-states`), `kiche`, `kaqchikel`, `tzutujil`, `itza`
  (to 1697), `cuzcatlan` and, in the
  Caste War, `chan-santa-cruz` (1850–1901); peoples without a state are
  `none` and have heat marks (`content/peoples/latin-america.yaml`), among
  them the Chachapoya (about 550–1475), whose towns were never united, and
  the Muisca chiefdoms (about 800–1450) between the Herrera period and the
  confederation. A heat mark leaves out each town, mission and held stage
  from the date of its event, and stays on top of a fill from an agreed line
  while its people held the land. Where a whole atom is filled though less
  land was held, the mark still lies on it until the atom is split or the
  land is held: the Maule south of the river (1500–1550), the Guairá
  (1557–1632), Corrientes (from 1588), Rio Grande do Sul (from 1801), the
  Araucanía, Arauco and Los Ríos (1552–1598) and Los Lagos (1558–1598), the
  land south of the Biobío (1600–1862), the Araucanía south of the Cautín
  (1881), Xaraguá (1496–1503) and Higüey (1496–1504), Cuba (1511–1514) and
  the Bahoruco (1519–1533), the eastern slopes of Junín, Pasco, Cusco,
  Ayacucho and Huancavelica (1500–1890), Darién and eastern Panama,
  Martinique and Guadeloupe (from 1635), Brokopondo (from 1667), Quiché and
  Huehuetenango beside the Lacandon forest (1500–1693), and in Mexico
  Chihuahua (1567–1696), Nueva Galicia, Nayarit, Sinaloa, Chiapas and the
  silver towns of the Chichimec country. The cultures of
  `peoples/americas-ancient.yaml` carry on
  past 800 to their sourced ends (Greater Nicoya and Gran Coclé to the
  conquest, the Zenú to 1535, Marajoara and Casarabe to about 1400). Spanish
  and Portuguese rule starts with the conquest or the first lasting town of a
  province, and covers only the land held: where that is much smaller than
  the atom, the atom is split along the towns, missions, forts, ranches and
  river posts (`content/borders/held-land/latin-america.yaml`, drawn with
  `--wobble 8`), and the stages grow as the land held grows. An atom is shown
  whole once a treaty between independent states, or an arbitration, has
  fixed every border around it: Brazil's interior in 1906 (Pará, Mato Grosso
  and the rest after the Suriname treaty), Acre and Ucayali in 1909, Patagonia
  and southern Chile in 1881, the Chaco in 1889 (Argentina) and 1938
  (Paraguay and Bolivia), Uruguay in 1851, the llanos and the Guajira in
  1891, the Essequibo in 1899, French Guiana in 1900, the Petén in 1882,
  southern Campeche and Quintana Roo in 1893, Putumayo in 1922 and Peru's
  and Ecuador's Amazon lands in 1942. Neighbouring atoms are filled together
  when their borders close, so no modern internal line shows on its own.
  Lines agreed only between colonial powers (Tordesillas, Madrid 1750, San
  Ildefonso 1777) fill nothing and are dashed treaty lines. Some Natural Earth
  codes are swapped: `EC-T` is Napo and `EC-N` Tungurahua; `GY-PM` is
  Cuyuni-Mazaruni, `GY-MA` East Berbice-Corentyne, `GY-CU` Pomeroon and
  `GY-ES` Mahaica-Berbice; its "Guainía" river is the Guaviare.
  Colonial polities: `castilla-del-oro`, `viceroyalty-of-peru` (New Castile
  before 1542), `new-granada`, `captaincy-general-of-guatemala`,
  `rio-de-la-plata` (from 1776), `venezuela` and `nueva-andalucia` (until the
  Captaincy General of 1777), `chile`, `brazil` and `grao-para-maranhao`,
  `dutch-brazil` (1630–1654), `france-antarctique` (1555–1567),
  `dutch-guiana`, `british-guiana`, `french-guiana` (France from 1946),
  `british-honduras` and the protected `mosquito-coast` (to 1894). After
  independence: `gran-colombia` (1819–1831), `central-america`
  (1823–1841), `peru-bolivian-confederation` (1836–1839),
  `buenos-aires-state` (1852–1861) and the `panama-canal-zone`
  (1904–1979); rebel states that held their land for a year or more as a
  recognised government (Cundinamarca and the United Provinces of New
  Granada, Guayaquil, the Chiapas junta, Los Altos, the Free State of the
  Isthmus, Artigas's Provincia Oriental) are shown; other rebel states,
  wartime occupations and colonies taken in the Napoleonic wars and handed
  back are war areas. Splits (`99g-latin-america.geojson`):
  `PA-3~canalzone`, `PA-8~canalzone`, `CO-AMA~leticia`, `BR-RS~missoes`,
  `CL-BI~arauco`, `AR-B~south`, `MX-CHP~soconusco`, `CR-P~coto`,
  `HN-GD~south`, `UY-CO~colonia`, `CL-LL~chiloe`, `BR-PR~guaira`,
  `BR-MS~apa`, the Puna de Atacama (`AR-A~puna`, `AR-Y~puna`, `AR-K~puna`),
  `PE-TAC~tarata` and `PY-15~occidental`.
- **Oceania** (`oceania.yaml`). Most of Oceania had no states in the base
  map's sense: Aboriginal Australia, New Guinea, Melanesia, New Zealand and
  most of Polynesia and Micronesia are `none` until a colony or treaty took
  them, and their peoples appear in the wars. Shown before the colonies:
  `tonga` (from about 950), the Saudeleur of Pohnpei (about 1100–1628), the
  Hawaiian island kingdoms (from about 1600, then `kingdom-of-hawaii`), the
  `kingdom-of-tahiti` (from 1815) and the `leeward-islands-kingdoms` (from
  1847). The Australian colonies hold only their settled districts, which grow
  stage by stage with the frontier (`AU-…~cumberland`, `~counties`,
  `~squatting` and so on in `held-land/oceania.yaml`, 1788–1893), and each
  colony is its own polity until `australia` (1901), which fills the whole
  continent. Fourteen Aboriginal nations or groups of nations have heat
  marks (`peoples/oceania.yaml`) from 3000 BCE, where the map begins, each
  until the frontier reached it; the Western Desert peoples until 1984. A
  mark leaves out a settled district from the date the colony holds it
  (the Midlands of Tasmania from 1804, the Nineteen Counties from 1829,
  the Swan River from 1829); the federal fill of 1901 does not cut the
  marks of the peoples who still held their land under it. Two held-land
  atoms are larger than the land held and still lie under a mark:
  Queensland's stage of 1868 (`AU-QLD~north`) takes in the Kalkadoon
  hills, held until 1884, and `AU-NT~cobourg`, given back for Port
  Essington in 1838–1849, takes in Fort Dundas on Melville Island.
  Lines between two colonies are drawn
  where both held the land up to them. New Zealand is filled from the
  Treaty of Waitangi (1840), with a heat mark for the Māori that shrinks
  with the sales and confiscations until 1885. The Polynesian settlers of
  Hawaiʻi (about 1250 until the island kingdoms, about 1600), Rapa Nui
  (about 1200 until Chile's annexation, 1888) and the Chathams (the Moriori,
  about 1500 until the Māori invasion, 1835) have heat marks, each reached
  by its voyage (`moves`). In New Guinea the colonies hold only their stations on the coasts
  (`PG-…~coast`, `held-land/oceania.yaml`, `99l-oceania.geojson`), growing
  from 1884 to 1913; the central highlands follow in 1933 and 1950, and the
  rest at independence (1975). The Anglo-German line of 1885 and 141° E
  are dashed colonial lines, and the Papuan peoples have a heat mark that
  leaves out each station and the highlands from the date they are held.
  Protectorates keep their own polity (Tahiti 1842–1880, the Cook Islands,
  Wallis and Futuna, Kauaʻi under Hawaiʻi 1810–1821). Military occupations
  are war areas, except those that became the administration of the time
  (Australia in German New Guinea and Nauru, New Zealand in Samoa and Japan
  in Micronesia from 1914, the United States in Micronesia from 1945). The
  Cook Islands and Niue are their own polities from self-government; New
  Caledonia, French Polynesia and Wallis and Futuna keep theirs to today;
  American territories are `united-states`. Splits
  (`99h-oceania.geojson`): `US-HI~kauai`, `US-HI~oahu`, `US-HI~maui`
  (`US-HI!` is the island of Hawaiʻi) and `CL-VS~rapanui`.
- **Checking borders.** `node tools/owners-at.mjs <date>
  [polities…] [--atoms <regex>]` lists who owns what on a date, and
  `node tools/owner-history.mjs <regex> [from] [to]` lists every change to the
  matching atoms with its source. Both read the content as it is, so there
  is no need to build first. To look at an area, open
  `/?box=<x,y,w,h>#/year/<year>` (km in the authoring projection, `tools/projection.mjs`; `node tools/box.mjs <lon> <lat> <width-km>`
  prints the box).
- **Polities in the drafts.** historical-basemaps lumps some unions together
  (the Polish–Lithuanian union, Denmark–Norway around 1000). The site keeps the
  Crown of Poland and the Grand Duchy of Lithuania apart until 1795, and uses
  `denmark-norway` only for the union of 1523–1814 (and the Kalmar years).
  Correct drafts that say otherwise.
- **Flip-flops.** The build warns when an atom goes A → B → A within 60 years
  and a draft keyframe is involved, which usually means the draft disagrees
  with a curated event. Fix the keyframe or the event. If the change is real
  (the Duchy of Warsaw, 1807–1815), record it in `content/borders/reviewed.yaml`.
- **Atoms.** Ids are ISO 3166-2 codes where Natural Earth has them (`SE-M`,
  `PL-MA`), otherwise its adm1 codes. `content/borders/atoms.json` lists them
  all with names and coordinates. A split atom is `<parent>~<name>`, such as
  `DK-84~bornholm`. Splits named after a year are the land a state held then:
  `~fi1938` (Finnish Karelia and Petsamo, in `RU-LEN`, `RU-KR`, `RU-MUR`),
  `~ee1938` and `~lv1938` (Petseri, Narva-taga, Abrene), `~ro1938` (Budjak,
  with `~ro1938~1856` for the part Moldavia held 1856–1878), `~pl1930`,
  `~de1930`, `~sax1783`-style `~sax`, `~pr1815` (Saxon until 1815, Prussian
  from 1815), `~sud` (the Sudetenland), `~us1945` (the American zone in
  Baden-Württemberg), `AT-4~muhl` (the Mühlviertel, Upper Austria north of the
  Danube, Soviet 1945–1955) and `AT-7~osttirol` (East Tyrol, British 1945–1955;
  `97-austria.geojson`) and so on. The German splits are historical regions:
  `DE-BY~bav` Old Bavaria, `DE-BY~bav~opf` Upper Palatinate, `DE-SN~olaus` Upper
  Lusatia, `DE-NW~lb` the left bank of the Rhine, `DE-NW~mark`, `DE-HE~hk`
  Hesse-Kassel, `DE-BW~baden~vorder` the Breisgau, and so on (see atoms.json).
  In the west: `FR-62~calais` the Pale of Calais, `FR-59~flandre` Walloon and
  maritime Flanders (Lille, Douai, Dunkirk; the rest of `FR-59` is Hainaut and
  the Cambrésis), `FR-57~metz`, `FR-64~bearn`, `NL-ZE~vlaanderen` Zeelandic
  Flanders and `BE-WLG~eupen` Eupen-Malmedy. In the south: `ES-HU~jaca` Upper
  Aragon, `ES-L~pallars` Urgell and Pallars, `ES-NA~tudela` the Ribera of
  Navarre, `ES-PM~menorca`, `ES-BA~olivenza`, the Neapolitan parts of Lazio
  (`IT-LT~gaeta`, `IT-FR~sora`, `IT-RI~cittaducale`), `IT-AL~casale` Montferrat
  and `IT-PV~pavese` (Pavia; the rest of `IT-PV` is the Lomellina and the
  Oltrepò, Sardinian from 1713). On the Adriatic (`95-adriatic.geojson`):
  `HR-08~cres` (Cres and Lošinj) and `HR-19~lastovo`, Italian 1918–1947;
  `HR-08~krk` (Krk and Rab), `HR-13~it1941`, `HR-15~it1941`, `HR-17~it1941`
  and `HR-19~korcula`, the Italian annexations of 1941; `HR-14~baranja`, north
  of the Drava. In the east (`90-east.geojson`):
  `GR-H~euboea`, `GR-G~achaea` (Achaea and Elis), `GR-L~dodecanese`,
  `GR-A~thrace` (Western Thrace), `TR-34~asia` (the Asian side of Istanbul), `RU-DA~derbent` (Derbent and the
  southern coast of Dagestan),
  `TR-17~gelibolu` (the Gallipoli peninsula), `RS-16~sandzak` and
  `RS-18~sandzak` (the Serbian Sandžak), and `~hu1938` for the four parts of
  southern Slovakia Hungary held in 1938–1945. `HU-BA~habHun`, `HU-SO~ottH` and
  `HU-VE~ottH` (from Sweden at War's map) follow the Habsburg–Ottoman line in
  Transdanubia. Before 800 (`held-land/before-800.yaml`,
  `99o-before-800.geojson`): `EG-ASN~nubia` Lower Nubia, above the First
  Cataract; `UA-43~kerch` the Kerch peninsula, the Bosporan Kingdom's land in
  Crimea; `UA-48~olbia` and `UA-51~ro1938~tyras` the land of Olbia and Tyras;
  and the deserts outside the oases of Sogdiana, Khwarazm and Parthia,
  `UZ-NW~kyzylkum`, `UZ-QR~kyzylkum`, `TM-D~karakum` and `TM-A~karakum`, which
  have no owner until the Abbasid conquest (748–750) and then go with their
  provinces.
- **Splits.** `content/borders/splits/*.geojson`, applied in file-name order:
  polygons in lon/lat with `{id: "<atom>~<name>", from: "<atom>", name}`. The
  part of the atom inside the polygon becomes the new atom (it may cut an atom
  made by an earlier split). To cut along a historical-basemaps border, use
  `node tools/split-from-hb.mjs <file> <year> "<NAME>" <suffix> "<name>" <atoms…>`.
  For a hand-drawn line, pass a GeoJSON file of polygons (each with a `NAME`)
  instead of the year; the tool folds slivers the same way. For land held
  along rivers and roads, describe it in `content/borders/held-land/*.yaml`
  and run `node tools/held-land.mjs <spec.yaml> <out.geojson>`. Each entry
  has a `name` and any of `rivers` (a Natural Earth river name with a `lat`
  or `lon` range and a buffer `km`), `points` (`[lon, lat, km]`), `lines`
  (`{path, km}`) and `rings` (plain polygons). The entry's `km` is the
  default buffer. `--wobble 8` (or `wobble: 8` on an entry) bends the outline
  by up to about 8 km along its length, so the straight sides of rings and
  roads do not read as surveyed lines; Latin America uses it. Pass the output
  to `split-from-hb.mjs` in place of the year. The 1783
  snapshot is unreliable in western Germany (its Prussia, Baden and a second
  "Bavaria" are later shapes); check a snapshot's polygon sizes first.
  Run `npm run geo` and `npm run draft` after adding splits (needs
  `npm run fetch-data` once); the draft gives a split atom its own owner only
  where it differs from its parent's.

## Adding a world region

Every province of the world is already on the map, with owners drafted from
historical-basemaps. A region gets its own history in this order:

1. **Polities.** Put the region's states in `content/polities/<region>.yaml`
   with `aliases` for the historical-basemaps names they replace (the build
   then redirects the automatic polities to them; check with
   `node tools/owner-history.mjs '^<ISO>-'`). Then
   `node tools/palette.mjs <region>.yaml` gives them colours
   that stand apart from their neighbours.
2. **Borders.** Correct the drafts with `tools/set-owner.mjs`, put dated
   changes in `content/borders/events/<region>.yaml`, and, once the region's
   borders are all events, add a range to `content/borders/curated.yaml` and
   the table above. Add splits where history needs lines that modern provinces
   do not have.
3. **Capitals and labels** in `content/capitals.yaml` and `content/labels.yaml`.
4. **Wars**, one file each, as above. `countries` uses ISO 3166 codes; the
   country filter groups them by world region (the UN M49 regions, from
   `content/borders/countries.json`, which `npm run geo` writes).
5. **Translations** of names, summaries and step titles into French and
   Swedish (step bodies may follow later), then `npm run build` and `npm test`.

## Labels: `content/labels.yaml`

Geographic labels give readers physical and regional landmarks. The renderer places polity names automatically.

```yaml
labels:
  - text: Scania
    lonlat: [13.6, 55.9]
    class: lbl-reg          # lbl-reg or lbl-sea, plus lbl-dim (fainter) or lbl-small
    min_zoom: 1.6           # only when zoomed in this far (1 ≈ the Sweden at War map scale)
    from: "1658"            # optional date range
    until: "1720"
  - text: Brenner Pass
    lonlat: [11.508, 47.004]
    class: lbl-reg lbl-dim lbl-small
    min_zoom: 2.2
    symbol: pass            # pass or ford: a glyph on the spot, the name beside it
```

A mountain pass (`symbol: pass`) or a ford (`symbol: ford`) is placed at the
spot itself: the summit of the pass, the crossing of the ford, from a
coordinate with a source (Wikipedia's, or the battle's). A ford that was a
bridge or dam later keeps no end date: the place is still where the armies
crossed. One named after what was built there or after the people who
settled by it (Jiayu Pass, a Ming fort; Kelly's Ford) has a `from`, as a
region name does. Give the passes and fords that campaigns turned on, not
every one.

A region name coined in the Middle Ages or later (Scania, Livonia, Manchuria,
Punjab) has a `from`, so that it does not show in antiquity. Where the
year the name is first recorded has been looked up (so far the Nordic and
Baltic names, such as Scania 811 and Livonia about 1000), it is that year,
with the record and its source in a comment on the line; elsewhere it is
`"800"`; physical names (the Alps, the Sahara) and old geographic names
(Mesopotamia, Nubia, Anatolia) have no `from`.

## Rivers and lakes: `content/water.yaml`

Rivers and lakes come from Natural Earth (`tools/build-geo.mjs`): its main
files, its finer files for Europe (near the curated core) and North America,
and its historic lakes. Each keeps its Natural Earth rank, and the map shows
finer water as the reader zooms in: rank 0–5 at every zoom, 6–7 from 0.9,
8–9 from 1.6 and finer from 2.6 (`WATER_TIERS` in `site/globe.js`, on the
labels' `min_zoom` scale). A lake shows no later than the rivers that run
through it. A river's label has a `min_zoom` no lower than its river's; the
build checks it.

Some lakes were not there at every date. `content/water.yaml` dates them,
by their Natural Earth names:

```yaml
natural: [Lake Il'Men', Mjøsa]     # reservoirs that were lakes before their dam
reservoirs:                        # reservoirs with no year, the wrong one, or gone again
  Kakhovka Reservoir: {from: "1956", until: "2023-06-06"}
historic:                          # lakes as they were before they shrank or were drained
  Aral Sea: {until: "1987"}
canals:                            # canals, from the day they opened to through traffic
  Suez Canal: {from: "1869-11-17"}
```

A reservoir shows from the year Natural Earth gives its dam (`from` under
`reservoirs` replaces it, `until` adds an end): before that, and after
`until`, the map shows the river it drowned (Natural Earth's centre line
through it). A natural lake later dammed or raised (Lake Ilmen, Oulujärvi)
goes under `natural`, so that it shows at every date. A historic lake shows
until its date; the lakes of today inside it (the North and South Aral Sea)
show from then, and the rivers that ran into it reach on to them. The build
fails on a reservoir with no year that is not listed, a historic lake with
no date, and a name that is not on the map. A canal in Natural Earth's
rivers shows from its `from` under `canals`; list a canal dug in modern
times there, so that it does not show before it was dug (an ancient one,
like the Gharraf, shows at every date).

## Marshes and deltas: `content/marshes.yaml`

Marshes and deltas are wet ground that armies went round, got stuck in or
hid in. Each is drawn with its kind's texture from map zoom 0.5 (`marsh`:
tufts of reeds, `delta`: fine dots; `MARSH_KINDS` in `site/lists.js`), with
no outline, as its extent is approximate:

```yaml
marshes:
  - name: Pontine Marshes
    kind: marsh                  # marsh or delta
    label: [13.05, 41.42]        # where its name goes; leave out if labels.yaml names it
    min_zoom: 1.6                # the name's
    until: "1939"                # from/until: dates; drained, flooded or formed
    source: <where the extent and the dates come from>
    rings: [[[12.62, 41.55], [12.98, 41.60], …]]
```

Some come from Natural Earth's geography regions, simplified; the rest are
outlined from their sources. Where a marsh lies in a delta, the delta's
rings leave it out, so that the two textures do not overlap. A marsh's
rings follow its extent at its largest within its period, from the
places its source names as its edges. A marsh drained in stages ends at
the date the most of it was gone; what was left after, if large, is a second
entry from that date. The build fails on an unknown kind, a missing source
and a ring of fewer than four points.

## Capitals and geographic references

`content/capitals.yaml` records the polity, period name, longitude and latitude,
and source for each seat. Optional `from` and `until` use the map’s date
precision. The start is inclusive and the end exclusive. A record applies only
while the polity holds mapped territory on the story or explorer date. For a
city-state too small to have a border atom, supply `point_only: true` and an
explicit founding date. Use the same coordinates for a shared city or a rename.
A seat starts and ends on the dates its sources give, not where a border
source begins (such as the keyframe of 800). When a polity's land starts
earlier, give it the seats of those years too. For example, Japan has the
palaces from Naniwa (645) to Nagaoka-kyō, then Heian-kyō from 18 November 794.
An automatic polity that redirects to a curated one shares its records, so give
a seat one record under one id. A second record for the same seat shows the
seat twice. A renamed seat ends one record and starts the next on the date of
the rename (Fort-Lamy, then N'Djamena from 6 April 1973). A record under a
redirected id shows as a seat of the curated polity, so a seat the curated
polity never had gets no record: Baikonur under `kab`, which redirects to
`kazakhstan`, would show as a second capital of Kazakhstan.

Give a temporary or concurrent seat a descriptive `role`. Use `Itinerant court`, `No permanent capital`, or `Territorial grouping`
for a sourced period without a single seat. Omit the name and coordinates
for those periods. For a documented city with a disputed location, keep its
name and source, omit the coordinates, and use `Unlocated seat`.
Each build emits `dist/data/capital-coverage.json`, with one entry per mapped
owner and period. It identifies unresolved periods.
The browser loads only the compiled located records and dated changes.

Physical references live in `content/labels.yaml`. Set `min_zoom` to the first
scale where the feature helps orientation. For a river, set `river` to its
name in the topology and provide a nearby coordinate. The build places its
label at the nearest vertex of the named river.

## Translations

English is the source language for historical data. The interface catalogs live
in `site/locales/`. To add a language, register its BCP 47 tag, native display
name, text direction and catalog in `site/locales/index.js`. Copy the English
message keys and keep placeholders such as `{year}` intact. For plural messages,
provide every category returned by `Intl.PluralRules` for that locale and use
`{count}` for the formatted number. Templates with named links accept those
placeholders in any order. Catalog messages are plain text.

Historical translations live in `content/locales/<tag>/`. The optional
`map.yaml` maps English source text to translated text under `polities`
(including dated names and the names of peoples), `labels`, `capitals`,
`capitalRoles`, `borderSources`, `peopleNotes` and `commanders` (their names,
summaries, notes, source titles, and the text of their trips). Each optional `wars/<war-id>.yaml` maps source text to its
translation within one war. This covers the name, summary, notes, source titles,
side names and legend text, step titles, display dates, prose, facts, link
labels, markers, arrows and areas. The build uses the same translations in both
the catalogue and the story. Keep YAML keys identical to the parsed source text
and quote strings that YAML would otherwise interpret. An edited English key
must be updated or removed in its translations. After rewriting English
text, `node tools/locale-prune.mjs` removes the stale translations (those
whose English text is gone) from `map.yaml` and the war files, keeping the
rest of each file as written, and `node tools/locale-todo.mjs <tag>` lists
what needs a new translation (`tools/locale-merge.mjs` adds them). Both run
the build's checks on the content, so they need no build first.

For example, in `content/locales/sv/wars/first-bremen-war.yaml`:

```yaml
First Bremen War: Första bremiska kriget
'Bremen, and a new king': Bremen och en ny kung
```

Omitted historical translations fall back to the English source. ISO display
dates and country names are formatted by the browser. Translate prose dates
and date ranges as ordinary strings. URLs, route IDs, chronological keys and
map geometry come from the source data. Run `npm run build` to validate the
catalogs and compile the translation files.

Some French historical entries were generated locally with
[Argos Translate](https://github.com/argosopentech/argos-translate) and its
English-to-French model. Review the French entries against the English sources
when correcting names, dates or wording.
