# World at War

An interactive map of the world's wars from 3000 BCE to today: who held which land on any date, and what each war changed.

## Land and ownership

**Atom**:
The smallest piece of land the map can colour on its own; every border is drawn along atom edges.
_Avoid_: region, cell, geom

**Split**:
An **Atom** cut out of another atom so that a border can follow a line the original atom did not have. A reference to an atom includes its splits unless it says otherwise.
_Avoid_: child, piece

**Polity**:
Anything that can own land: a kingdom, empire, republic, colony or other governed territory, possibly with earlier names over time.
_Avoid_: state, country, owner (as a synonym)

**Owner**:
The **Polity** holding an **Atom** on a given date.
_Avoid_: state, holder

**No owner**:
Land held by no **Polity** that passes the **State test**, such as tribal lands or open steppe; it may carry a **People**'s heat mark.
_Avoid_: unowned, empty

**State test**:
The rule that decides whether a group counts as a **Polity**: a central ruler or council governing a territory beyond a single community. "State" means nothing else here.

**Keyframe**:
A drafted record of every **Atom**'s **Owner** for one year, taken from historical base maps and corrected by hand.
_Avoid_: snapshot, base map

**Draft owner**:
The **Owner** a **Keyframe** gives an **Atom**; it holds until a later keyframe or a **Border event** says otherwise.

**Border event**:
A dated, curated change of **Owners** for some **Atoms**, usually a treaty or conquest.
_Avoid_: change, delta (as names for it)

**Curated range**:
A **Period** in which only **Border events** may change the listed **Atoms**; keyframes are ignored for them there.

**Border timeline**:
Every **Atom**'s **Owner** on every date, worked out from the **Keyframes**, **Border events** and **Curated ranges**. It has an entry for each date on which some owner changes, and nothing in between.
_Avoid_: history, state (as names for it)

**Map at a date**:
Everything the map shows for a **Border date**, a **Name date** and a **Focus**: each **Atom**'s **Owner**, the capitals, the polity names, the **People** heat marks and **Migrations** under way, the treaty lines, the dated labels and the dated lakes (reservoirs from their dam, historic shores until they shrank) with the rivers they drowned, the canals from their opening, and the **Marshes** of the date. The same dates always give the same map.

**Marsh**:
Wet ground drawn with a texture over the land: a marsh, fen or swamp (reeds), or a river delta (fine dots), each in its period, until it was drained.
_Avoid_: wetland (as the general term)

**Focus**:
The polities on the sides of the war being shown; the map fades every other **Owner**.

**People**:
A group without a state in the sense of the **State test**, drawn as a heat mark over the land it controlled.
_Avoid_: tribe (as the general term)

**Migration**:
A **People**'s move from one land to another, in stages; each stage is drawn as chevrons in the people's ink along the way it went, while it is under way, and the heat mark moves with it.
_Avoid_: wandering, trek (as the general term)

## Wars

**Side**:
One party to a war: one or more **Polities** that fought together, drawn in one **Ink**.
_Avoid_: faction, team

**Ink**:
The strong colour a **Side** is drawn in: its markers, moves and hatching. One of a fixed list, so every ink looks right in both themes.
_Avoid_: colour (for a side), palette colour (that is a polity's fill)

**Step**:
One moment of a war, shown as one map with its text: a **Border date**, a **Name date**, markers, moves and areas.
_Avoid_: slide, page, frame

**Outcome**:
A war's last **Step**: how it ended and what each **Side** won and lost, in land, men, ships and money. Its map is framed around the whole war, on the **Border date** after the peace, and shows the land that changed hands between the sides, worked out from the **Border timeline**.
_Avoid_: result slide, summary step, aftermath

**Marker**:
A point on a **Step**'s map, of one fixed kind (a battle, a siege, a treaty …), with a name placed beside it.
_Avoid_: pin, icon

**Area**:
Land a **Step** shades, in one fixed style: occupied, gained, pledged, lost, a union outline, contested, or a front line.
_Avoid_: zone, overlay, region

**View**:
The part of the world a **Step** opens on. Written as a centre and size or two corners, or fitted to everything the step shows, marker names included.
_Avoid_: box, viewport (in the content)

**First visit**:
What a reader loads before the map can be drawn the first time: the page, its scripts and style, and the data it fetches at once. Everything else is loaded when needed.

**Lens**:
Steps gathered from many wars into one reading order, by their sort dates: every step of a country's wars (tagged with the country, or with none), or every step tagged with a **Commander**, with their **Trips**.
_Avoid_: view (that is where a **Step** opens), playlist

**Commander**:
A person whose campaigns a reader can follow across wars, such as a general, an admiral or a ruler who led armies in person: their **Lens**.
_Avoid_: hero, leader, person (in code)

**Trip**:
A step of a **Commander**'s own, told in their file rather than in a war: a voyage, exile or meeting that mattered to their story, read in their **Lens** with their war steps. Its **Journey** is drawn on the map.
_Avoid_: journey step, travel (in code)

**Battle**:
One battle told at its own scale, minute by minute, on a site of its own (a repository `waw-battle-<id>` made from `waw-battle-template`), opened from its war's **Step** in a full-screen overlay. Listed in `content/battles.yaml`.
_Avoid_: battle step, mini-site

**Unit**:
On a **Battle** site, one body of troops, one ship or one formation of aircraft, drawn to scale where it stood at each moment of **Battle time**.
_Avoid_: counter, token, piece

**Battle time**:
The clock time of a **Battle**, which its dial turns through without stopping at steps.
_Avoid_: timeline (that is the year view's)

**Journey**:
The way a **Commander** went on a **Trip**, **Leg** by leg, each a smooth line, not an arrow, for it was no move in a war: solid by land, dashed by sea or river, flowing the way they went.
_Avoid_: trail, path, route (as names for it)

**Leg**:
The part of a **Journey** gone one way, by land, by sea or by river; each leg goes on from where the one before ended.
_Avoid_: section, stage (a **Migration** has those)

## Translations

**Stale translation**:
A translation whose English source text no longer exists, because the English was rewritten or removed. The build refuses it.

**Missing translation**:
English text the reader sees that has no translation in their language yet; the site shows the English.

## Time

**Border date**:
The date whose **Owners** the map shows. For a war step it is the step's `borders` date.

**Name date**:
The date whose polity names and capitals the map shows. For a war step it is the step's `when`, which may differ from its **Border date**; in the year view the two are the same.

**Year before 1**:
A year BCE. Content writes it with a minus sign, counted as historians count it, with no year 0: `"-480"` is 480 BCE, and the year after `-1` is `1`. The site shows it as "480 BCE", never with the minus sign.
_Avoid_: negative year (on screen), BC

**Approximate date**:
A date known only roughly, written with `c. ` before it in the content (`"c. -2334"`). It sorts and draws like the plain date; the site shows "c. 2334 BCE".
_Avoid_: fuzzy date, circa date

**Year dial**:
The wheel above the long slider that turns through the years one at a time; about a hundred years are in view, and the rest are "under" the wheel. The long slider below it is for big jumps.
_Avoid_: knob, wheel picker

**Long slider**:
The slider under the **Year dial** that runs over the whole timeline, for big jumps. Its scale gives recent centuries more room than old ones.

**Period**:
A dated range that includes its start date and excludes its end date, so a change on the end date already belongs to what comes next. Every dated range in the content is a period.
_Avoid_: span, interval
