# Roadmap: the whole world, free on GitHub Pages

The site is going to cover the wars of the whole world, from 3000 BCE to today,
and stay free for everyone on GitHub Pages. This file is the plan. Each batch is
built, tested, checked in a browser, committed and pushed (every push to `main`
deploys), and ticked off here.

## Limits we design for

GitHub Pages ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)):
published site at most 1 GB, repository 1 GB recommended, soft bandwidth limit of
100 GB a month, deployments time out after 10 minutes, no commercial use.

Our own budgets:

- **First load at most 1.2 MB gzip**, whatever the number of wars. The build
  fails above it. This is what keeps the site fast on phones and keeps the free
  bandwidth enough for many visitors.
- **Everything else is loaded when needed**: a war when it is opened, the
  catalogue text of a period when the year list shows it, the border changes of a
  century when the map shows it.
- Site under 300 MB and repository under 500 MB with the whole world in it.

Measured before this plan (478 wars, 3 languages): site 24 MB, repository 12 MB,
first load 1.05 MB gzip (1.41 MB for French and Swedish), build 2 s.

## Phase 1: load data on demand

- [x] **Batch 1: the war catalogue on demand.** `wars.json` keeps only what the
  timeline and the lists need to start (id, name, dates, tier, countries, number
  of steps). Summaries, step titles and sources move to one file per century in
  `data/catalogue/`. The year list loads the centuries it shows; search and the
  country view load what they need on first use. Translations split the same
  way: the per-language index keeps war names only. A size test fails the build
  above the first-load budget. *Done: first load 1.05 → 0.91 MB gzip (French and
  Swedish 1.41 → 1.03); `wars.json` 162 → 16 KB gzip.*
- [x] **Batch 2: the border timeline on demand.** `borders.json` keeps the
  polities and the dates of border changes. The changes themselves and their
  notes move to one file per century in `data/borders/`, each starting from a full
  snapshot, so the map needs only the century it shows. Translated border notes
  split the same way. The tools that read the built timeline read the century
  files. *Done: first load 0.77 MB gzip (French and Swedish 0.79), or 0.82
  (0.91) counting the largest century files, which a visit also needs.*

## Phase 2: a world base map

- [x] **Batch 3: every province of the world is an atom.** `build-geo.mjs` makes
  atoms of all Natural Earth admin-1 regions, in detail where the map is curated
  and coarser elsewhere, within the geometry budget (about 0.8 MB gzip). Owners
  for the new atoms are drafted from historical-basemaps for every keyframe year
  (`npm run draft`, which keeps hand corrections), with automatic polities for
  names that have no curated polity yet. *Done: 4,674 atoms (2,348 new), 137
  modern countries in `content/polities/world.yaml`, about 650 automatic
  polities, recoloured by the new `tools/palette.mjs` so that neighbours stand
  apart. Geometry 0.80 MB gzip (rivers simplified more, polity colours built in
  the browser instead of `polities.css`); first load 1.03 MB gzip, French and
  Swedish 1.12. If later waves push past the budget, the next lever is loading
  the provinces outside the core after the first render (about 270 KB).*
- [x] **Batch 4: a world-ready interface.** The country filter grouped by world
  region; the home view and the start view decided by the war or year in view;
  texts that say "Europe" made neutral where they describe the map; README and
  CONTENT_GUIDE updated (regions, border ranges, how to add a region). *Done:
  the filter is grouped by UN M49 region (`content/borders/countries.json`);
  picking a country out of sight turns the globe to its main territory; leaving
  a war far from Europe keeps the map in that part of the world. Step views and
  arrow curves are worked out around each step's own centre instead of central
  Europe, so they are true anywhere on the globe; this also reframed the
  existing steps in Russia and the Near East (and automatic views now leave
  room for marker names). The map's accessible name is "Historical map"; the
  title and subtitle keep "Europe" until the name is decided (see below), as
  they describe what is on the site.*

## Phase 3: content, one world region at a time

Each wave: curate the region's borders (polities, events, a curated range), write
its wars with parallel writer agents from a shared brief, fact-check the generated
border notes and a sample of wars, translate the catalogue (names, summaries,
step titles) into French and Swedish, then build, check and push. Rough sizes
below are the number of new war entries (tiers A, B and C).

- [x] Wave 7: Iran, Mesopotamia, Arabia, Afghanistan and Central Asia (~80)
  *Done: 101 wars (21 tier A, 53 B, 27 C; 256 steps), from the Fourth Fitna
  (811) to the Yemeni Civil War and the 2026 Iran war (both ongoing, last
  updated 27 November 2026). Borders are curated from 800 in
  `events/iran-central-asia.yaml` and `events/arabia.yaml` (265 events,
  fact-checked), with 70 new polities, 99 capital tenures and 14 labels; `none`
  marks land outside any state. Catalogue text, polity names, border notes,
  capitals and labels are in French and Swedish. Known limits: the Eastern
  Province atom also covers the Empty Quarter, and in Afghanistan Natural
  Earth's `AF-PAR` lies in Panjshir and `AFG-1753` ("Urozgan") is Daykundi.
  Drafts outside the region still show in some steps until their waves: Pakistan
  appears as the Maratha Confederacy in 1842 (wave 8), and the Kazakh steppe as
  "Turan" in the 1860s (wave 9).*
- [x] Keep the first load under budget as the catalogue grows: French and
  Swedish visitors load one translated century file instead of the English one
  plus a translation map, and heavy centuries (the 1900s) are split into
  smaller files. *Needed before wave 8: the French first load reached 1.18 MB
  of the 1.2 MB budget with wave 7.*
  *Done: the build cuts a century whose catalogue or border file would pass
  64 KB or 80 KB of raw JSON (in its largest language) at year boundaries, and
  `borders.json` lists the files (`buckets`). The 1800s and 1900s are now in
  two or three files each. Each language gets complete translated copies, so a
  French visit no longer loads the English text as well. First load: en 1.02 MB
  gzip, fr and sv 1.05 (were 1.05, 1.18 and 1.17). Searching in French or Swedish
  now matches the translated summaries only; war names match in both languages.*
- [x] Wave 8: South Asia (~100)
  *Done: 120 wars (30 tier A, 49 B, 41 C; 327 steps), from the Tripartite
  Struggle (786) to the Afghanistan–Pakistan war and the insurgencies still
  going on (last updated 27 November 2026). Borders are curated from 800 in
  `events/south-asia.yaml` (309 events, fact-checked), on 41 new splits for the
  historical regions of Uttar Pradesh, Madhya Pradesh, Maharashtra, Karnataka,
  Rajasthan and others (`splits/98-south-asia.geojson`), with 116 new polities,
  29 war actors, 193 capital tenures and 17 labels. Catalogue text, polity
  names, border notes, capitals and labels are in French and Swedish, and so
  are the names of the world's modern countries, which were still in English.
  `tools/palette.mjs --region` now also keeps apart polities that are shown
  together in a region (near-identical pairs in South Asia: 559 → 175). Known
  limits: small princely states (Bharatpur, Khairpur, Tehri, Rampur) fall
  inside British atoms; Dadra and Nagar Haveli shares an atom with Daman and
  Diu, so it shows as Portuguese until 1961; Aksai Chin has no atom of its own
  and is drawn in war steps only. Site 32 MB, first load 1.03 MB gzip (fr and
  sv 1.07).*
- [x] Wave 9: China, Mongolia, Tibet and the steppe east of the Urals (~120)
  *Done: 156 wars (37 tier A, 61 B, 58 C; 436 steps), from the Tang–Tibetan
  war of 801 to the Xinjiang conflict and the Kazakh unrest of 2022. Borders
  are curated from 800 for China, Mongolia, Taiwan, Hong Kong, Macau, eastern
  Kazakhstan and Siberia (without Sakhalin and the Kurils, which come with
  wave 10), and from 1236 for western Kazakhstan, in `events/east-asia.yaml`
  (278 events, checked by two fact-checkers and against the writers' stories),
  on 45 new splits for the historical regions of Hebei, Shanxi, Gansu, Inner
  Mongolia, Liaoning, Xinjiang, Tibet and the leased territories
  (`splits/99-east-asia.geojson`), with 63 new polities, 80 war actors, 116
  capital tenures and 39 labels. Catalogue text, polity names, border notes,
  capitals and labels are in French and Swedish. Known limits: Derge and the
  1917–1932 Sino-Tibetan line in Kham have no atom of their own; occupations
  (Japan in China 1937–1945, Hong Kong 1941–1945) and the warlord and Communist
  zones are drawn in war steps only. Side move and success labels in war legends
  are still English in French and Swedish for every wave (1,652 strings).
  Site 35 MB, first load 1.05 MB gzip (fr and sv 1.10).*
- [x] Wave 10: Korea and Japan (~60)
  *Done: 100 wars (14 tier A, 38 B, 48 C; 202 steps), from the Emishi wars
  (774–811) to the clashes on the Northern Limit Line (1999–2010), with the
  Imjin War, the Korean War, the Genpei, Ōnin and Boshin wars and the Soviet
  landings on South Sakhalin and the Kurils. Borders are curated from 800 for
  Korea, Japan, the Ryukyu Islands, Sakhalin and the Kurils in
  `events/korea-japan.yaml` (58 events, checked by two fact-checkers), on 11
  new splits (South Sakhalin, the southern and northern Kurils, the Matsumae
  tip of Hokkaido, the Amami and Sakishima Islands, Yonghung, and the land on
  each side of the 38th parallel; `splits/99b-korea-japan.geojson`), with 13
  new polities, 85 war actors, 24 capital tenures and 11 labels. Japan is one
  state throughout; the American and Soviet military governments in Korea
  (1945–1948) and the American administration of the Ryukyus (1946–1972) are
  on the base map as the map of their time. Catalogue text, polity names,
  border notes, capitals and labels are in French and Swedish. Known limits:
  the old provinces and daimyo domains of Japan do not match today's
  prefectures, so domains and fronts are drawn approximately; battles fought
  within a few kilometres are told with one or two markers, because the map
  cannot zoom in further; German and Japanese Micronesia (1885–1944), which
  the Siege of Tsingtao touches, waits for Oceania (wave 16). Site 39 MB,
  first load 1.06 MB gzip (fr and sv 1.11).*
- [x] Wave 11: Southeast Asia (~70)
  *Done: 155 wars (31 tier A, 68 B, 56 C; 428 steps), from the Nanzhao raids
  on the Pyu (832–835) to the battle of Marawi (2017), with the Mongol
  invasions of Đại Việt, the Forty Years’ War, the Burmese–Siamese wars, the
  Tây Sơn wars, the Java and Aceh wars, the Philippine Revolution and the
  Philippine–American War, the Second World War in Burma, Malaya and the
  Philippines, the Indochina wars and the conflicts in Myanmar. Borders are
  curated from 800 for Myanmar, Thailand, Laos, Cambodia, Vietnam, Malaysia,
  Singapore, Brunei, Indonesia, the Philippines and Timor-Leste in
  `events/southeast-asia.yaml` (252 events, checked by two fact-checkers),
  on 25 new splits (`splits/99c-southeast-asia.geojson`), with 100 new
  polities, 100 war actors, 155 capital tenures and 24 labels. Protectorates
  and vassals keep their own colour until annexed; the Viet Minh zones, the
  Indonesian Republic of 1945–1949 and the First Philippine Republic are war
  areas, not base-map states; the Thai gains of the Tokyo convention
  (1941–1946) and Indonesian rule in East Timor (1976–1999) are on the base
  map. Catalogue text, polity names, border notes, capitals and labels are in
  French and Swedish. Known limits: the Balinese kingdoms (Karangasem, Badung,
  Tabanan and the rest) share one area, and Pagan has no split of its own;
  the Paracel and Spratly Islands and the Banda Islands have no land on the
  map, so the Banda war is told with markers and a drawn outline; steps whose
  places lie a few kilometres apart (Singapore 1942, Banda, Badung) use close
  views. Site 45 MB, first load 1.07 MB gzip (fr and sv 1.13).*
- [x] Wave 12: North Africa, the Sahel and the Horn of Africa (~70)
  *Done: 129 wars (43 tier A, 54 B, 32 C; 454 steps), 124 new and 5
  rewritten, from the Fatimid conquest of Ifriqiya (902–909) to the war in
  Amhara and the Sudanese civil war (both ongoing), with the Almoravid and
  Almohad wars, the Hilalian invasion, the Ethiopian–Adal war, the Moroccan
  invasion of Songhai, the Barbary wars, the French conquests of Algeria, the
  western Sudan and Morocco, the Mahdist war, the Italian wars in Libya and
  Ethiopia, the North African campaign, the Algerian War, the Western Sahara,
  Eritrean and Ogaden wars, the civil wars of Chad, Sudan, Somalia and Libya
  and the wars in Mali and Burkina Faso. Borders are curated from 800 for
  Morocco, Western Sahara, Algeria, Tunisia, Libya, Mauritania, Mali, Niger,
  Chad, Sudan, South Sudan, Eritrea, Djibouti, Ethiopia, Somalia and
  Somaliland in `events/north-africa-horn.yaml` (296 events, checked by two
  fact-checkers), on 14 new splits (`splits/99d-north-africa-horn.geojson`),
  with 74 new polities, 103 war actors, 119 capital tenures and 33 labels.
  The Ottoman regencies of Algiers and Tunis are their own polities, Tripoli
  under the Karamanli (1711–1835); Italian East Africa is shown in Ethiopia
  1936–1941 and in Eritrea and Somalia until the 1947 peace treaty, and
  Italian Libya likewise until 1947; Western Sahara is one territory from
  February 1976 and Somaliland is shown on its own from May 1991. Mahdist
  conquests before the fall of Khartoum, rebel zones and the jihadist areas
  of the Sahel are war areas. Catalogue text, polity names, border notes,
  capitals and labels are in French and Swedish. Known limits: Samori’s
  Wassoulou, Rabih’s Bornu and the Boko Haram war reach into wave 13 lands
  and wait for it; Congo and Tanzania still show inherited names there.
  First load 1.09 MB gzip (fr 1.16, sv 1.15), close to the 1.2 MB budget.*
- [x] Keep the first load from growing with war actors: `borders.json` and the
  language indexes carry only the polities the map can draw (owners in the
  border timeline and states of capitals). The armies, rebels and coalitions
  that only war sides name stay out, since the site never draws them.
  *Needed before wave 13: the French first load reached 1.16 MB with wave 12.
  Done: 2,053 polities, 1,418 shipped; first load en 1.07 MB gzip, fr and sv
  1.13 (were 1.09, 1.16 and 1.15). Translations are still checked against
  every polity, so a translated actor name is not an error.*
- [x] Wave 13: Africa south of the Sahara (~100)
  *Done: 142 wars (35 tier A, 59 B, 48 C; 381 steps), 141 new and the
  Portuguese Colonial War rewritten, from the Hausa wars (from about 1450) to
  the wars in Kivu, Cabo Delgado and the Anglophone regions of Cameroon (all
  ongoing), with the Portuguese wars in Kongo, Ndongo, Mutapa and on the
  Swahili coast, the rise of Asante, Dahomey and the Zulu kingdom, the Fulani
  jihads, the Xhosa and Boer wars, the conquests of the scramble for Africa,
  the Herero and Nama genocide, Maji Maji, the African campaigns of the First
  World War, Mau Mau, the wars of independence in Portuguese Africa and
  Rhodesia, the Congo crisis, Biafra, apartheid and the border war, the
  genocide against the Tutsi and the Congo wars, the Liberian and Sierra
  Leonean civil wars and the Boko Haram insurgency. Borders are curated from
  800 for every country south of the Sahara in `events/africa-south.yaml`
  (364 events, checked by two fact-checkers), on 32 new splits
  (`splits/99e-africa-south.geojson`: the Swahili and Mozambique coasts,
  Lunda, Luba and Kasanje, Zululand and the New Republic, British
  Bechuanaland, the Conquered Territory and others), with 114 new polities,
  133 war actors, 207 capital tenures and 27 labels. A state keeps its own
  colour until it is conquered or absorbed, not when it signs a protectorate
  treaty; German colonies become mandates on 10 January 1920; Rhodesia is
  shown under Zimbabwe’s names. Catalogue text, polity names, border notes,
  capitals and labels are in French and Swedish. Known limits: tribute is
  not shown, nor bantustans or rebel states (Biafra, Katanga), which are war
  areas; Neukamerun is approximated by four provinces, and Northern
  Cameroons, German Dagbon, Mayotte, Witu, Venda and Barue are not shown.
  First load 1.09 MB gzip (fr and sv 1.15).*
- [x] Wave 14: North America and the Caribbean (~100)
  *Done: 153 wars (28 tier A, 70 B, 55 C; 432 steps), 152 new and the
  Spanish–American War rewritten, from the Norse in Vinland (about 1003) and
  the Tepanec War (1428) to the Mexican drug war and the gang war in Haiti
  (both ongoing), with the Aztec wars, the Spanish conquests of the
  Caribbean, the Aztec Empire, the Tarascan state and Yucatán, the Beaver
  Wars and the colonial wars of New France, New England and New
  Netherland, the Pueblo Revolt, the French and Indian War, the American
  Revolutionary War, the Haitian Revolution, the War of 1812, the Mexican
  and Cuban wars of independence, the Texas Revolution and the
  Mexican–American War, the wars against the Native nations from the
  Seminole wars to Wounded Knee, the American Civil War, the Caste War of
  Yucatán, the French intervention in Mexico, the North-West Rebellion,
  the Mexican and Cuban revolutions, the American occupations in the
  Caribbean and the crises of the Cold War. Borders are curated from 800
  for Mexico, the United States (without Hawaii), Canada, Bermuda and the
  Caribbean in `events/north-america.yaml` (192 events, checked by two
  fact-checkers), on 23 new splits (`splits/99f-north-america.geojson`: the
  1783 line, the Red River basin, the Continental Divide, the Adams–Onís
  line, the Nueces Strip, the Gadsden Purchase, the Florida Parishes and
  the West Florida coast, southern Quebec and Ontario, Labrador, Cape
  Breton, Vancouver Island, the Mixteca and the Delaware valley), with 38
  new polities, 146 war actors, 81 capital tenures and 38 labels. The
  Native nations north of Mexico are not on the base map (the provinces
  are too coarse) and appear in the wars as areas; a colony is shown from
  its first lasting settlement, other land from the treaty or formal
  claim; rebel governments are war areas, except the Republic of Texas;
  wartime occupations are war areas, except the American military
  government of Cuba (1899–1902). Catalogue text, polity names, border
  notes, capitals and labels are in French and Swedish. Known limits: Cape
  Breton as a separate colony (1784–1820) and French Plaisance in
  Newfoundland are not shown; Central America follows in wave 15 and
  Hawaii in wave 16. First load 1.10 MB gzip (fr and sv 1.17).*
- [x] Keep the first load under budget for the last waves: the base map
  comes in two files. *Done: the atoms of the curated core (Europe, North
  Africa, the Near East) and the land and water near them stay in
  `atoms.topo.json`; the rest of the world moves to `atoms-far.json`, which
  the site loads right after the first render (`site/topology.js`; a story
  waits for it). First load en 0.72 MB gzip, fr and sv 0.79 (were 1.10 and
  1.17); the rest of the world is 0.39 MB more.*
- [x] Carry-overs from waves 12–14. *Done: Samori Touré’s state now holds the
  Wassoulou and Bougouni country (`ML-3~wassoulou`, 1882–1894); Cape Breton is a
  separate colony from 1784 to 1820; the Mali Empire’s reach into Burkina Faso
  was checked and left as it is (the sources do not support more). Also fixed:
  35 war facts whose unquoted labels contained a comma and broke into three
  parts; the build now rejects facts that are not [label, value].*
- [x] Wave 15: Central and South America (~100). *Done: 155 wars (13
  tier A among them: the conquests of Guatemala and the Inca Empire, the
  Arauco War, the Dutch in Brazil, Túpac Amaru II, the independence wars of
  Venezuela, Colombia, Argentina, Chile and Peru, the Paraguayan War, the
  War of the Pacific, the Thousand Days’ War, the Chaco War, the Central
  American civil wars of 1960–1996, the Colombian conflict, and the
  Falklands War, upgraded), plus new steps in the Anglo-Spanish War of 1585
  and the War of the Oranges. The base map of the region is curated from
  800 (`latin-america-north.yaml`, `latin-america-south.yaml`, 329 events,
  18 splits): Wari, Tiwanaku, Chimor, the Inca stages and the Muisca, the
  Maya kingdoms, the viceroyalties, Gran Colombia, the Central American
  federation and the Peru–Bolivian Confederation. Every war and every
  border note was fact-checked by a second agent. All texts, polity names,
  border notes, capitals and labels are in French and Swedish.*
- [x] Wave 16: Oceania, and the non-European theatres of the world wars and of
  wars already on the map (~40 new, plus new steps). *Done: 58 wars: the
  Pacific War (14 steps) and its campaigns (New Guinea, Guadalcanal, the
  Solomons, the Gilberts and Marshalls, the Marianas, Iwo Jima, Okinawa,
  the air raids on Japan), Napoleon in Egypt and Syria, the First World
  War in Mesopotamia, Sinai and Palestine and Persia, the Arab Revolt,
  Syria–Lebanon, Dakar, Gabon and Madagascar in 1940–1942, the Australian
  frontier wars, the New Zealand wars, the wars of Hawaii, Tahiti, Samoa,
  Tonga, Fiji, Guam and New Caledonia, and modern Bougainville, Fiji, the
  Solomons and New Caledonia; new steps in the Seven Years’ War (the war
  outside Europe), the Napoleonic Wars and the First World War (Africa,
  Asia and the Pacific). Oceania’s base map is curated from 800
  (`oceania.yaml`, 111 events; Tonga, the Saudeleur, the Hawaiian
  kingdoms, Tahiti, each Australian colony). Fact-checked like wave 15.
  Known limits: Hawaii and the islands lie outside the full-detail core,
  so close-up steps there look coarse; the Gilberts have no atom of their
  own. All texts are in French and Swedish.*

That is about 850 new wars, roughly 1,300 in all. More can follow at the same
cost per war (about 50 KB of site each, in three languages).

## Phase 4: from 3000 BCE

Decided 2026-12-06: the site goes back to 3000 BCE. English writes years before
year 1 as "480 BCE". Content writes them with a minus sign and the year as
historians count it, with no year 0 (`start: "-480"` is 480 BCE); the site never
shows the minus sign. The year control gets a dial for small steps (100 years in
view, a flat arc) above a long slider for big jumps, whose scale gives recent
centuries more room (curve 0.75; tried on a test page against straight and
other curves). Everything after 800 keeps working as it does, and each batch
either leaves the site unchanged (checked with `tools/compare.mjs`) or only adds.
French and Swedish texts for the new wars, polities and peoples come later,
in one go.

- [x] **Batch 17: one date module for every year.** `site/dates.js` is the only
  code that knows how a date key is written: `dateKey`, `yearOfKey`,
  `keyOfYear`, and the number of years between two dates across the missing
  year 0. Keys for years 1–9999 stay as they are, so the built site is
  byte-identical; a year before 1 is written as `-` and 10000 minus the year
  (480 BCE is `-9520-00-00`), so keys still sort in date order as plain text.
  Every place that read a year with `slice(0, 4)` goes through it: buckets,
  the build, the tools, the year list and the slider. *Done: `dist/data/` is
  byte-identical and every compared page the same; a BCE century's file is
  named by its first year (`-9500` for 500–401 BCE); keyframes for years before
  1 are `bce0480.json`, war files `bce0499-….yaml`; a step's sort date reads
  "480 BCE" as -480.*
- [x] **Batch 18: the dial and the long slider.** The year control gets a dial
  for single years (drag, flick, sideways swipe, arrow keys) above a long slider for
  big jumps, both moving together with ‹ › and the year shown as today. The
  slider runs from the first date the content has, so it starts at 800 until
  there is content before it. Years before 1 show as "480 BCE". *Done: the
  dial is a canvas (`site/year-dial.js`), the slider's scale and its tick
  labels are in `site/year-scale.js`; checked in headless Brave by driving
  drag, flick, keys, ‹ › and the slider at 1300 and 500 px. In the
  full-window map the dial is hidden and the slider stays.*
- [x] **Batch 19: approximate dates.** A war, border event, polity name or
  capital may have a date that is only known roughly; it sorts and draws like
  the plain year and shows as "c. 2334 BCE". CONTENT_GUIDE.md says which
  chronology to follow (the middle chronology for Mesopotamia). *Done: a
  date starting with `c. ` is accepted wherever content has dates (not
  keyframes or the reviewed list) and sorts like the plain date; a war's
  approximate ends are marked in the catalogue (`ca`) and shown as "c."
  (French "v.", Swedish "ca") in the lists and in step and marker dates.*
- [x] **Batch 20: drafted borders before 800.** Keyframes drafted from the
  historical-basemaps maps for 3000, 2000, 1500, 1000, 700, 500, 400, 323, 300,
  200, 100 and 1 BCE and 100–700, with automatic polities for names that have
  no curated polity yet. The first load stays within its budget. Coastlines
  stay modern. *Done: 19 keyframes; `content/borders/draft-names.yaml` drafts
  about 190 peoples, cultures and ways of life with no owner (the state test)
  and joins variant names; 150 automatic polities; curated ranges that start
  in 800 take over from the drafts then, so every owner from 800 on is
  unchanged. Medieval region labels start in 800. First load 0.70 MB gzip.
  Left for the waves: historical-basemaps repeats the Near East and East Asia
  in 1500, 1000 and 700 BCE (only the Hittites after their fall, David and
  Solomon in 1500 BCE and Assyria in 700 BCE are hand-corrected); groups
  drafted as one fill (Greek city-states, Zhou states, Hindu kingdoms,
  minor states, Sixteen Kingdoms, Maya chiefdoms and states); early dated
  names (Chola Empire, Japan).*
- [x] Wave 17: the Near East, Egypt and the eastern Mediterranean, 3000 BCE–800:
  Sumer and Akkad to the Abbasids; curated borders, peoples and wars. *Done:
  108 wars (13 tier A, 33 B, 62 C; 146 steps); a curated range "Near East
  before 800" over Egypt, the Levant, Anatolia, Cyprus, Iraq and Arabia with
  269 border events in three files by period; 89 polities and 14 war actors;
  35 peoples. Arabia, which no other wave covered, is part of it. Outside
  the range events/world.yaml follows the caliphates until the regional
  ranges start in 800: Iran, Khurasan, Armenia and Arran from 651, Iberia,
  Septimania, Ifriqiya and Libya from 711. Keyframe 700's Sasanian atoms
  are now Umayyad, Elam holds Khuzestan in 3000 and 2000 BCE, and the drafted
  Roman Republic is merged into `roman-empire`.*
- [x] Wave 18: Greece, Rome and the rest of Europe. *Done: 171 wars (17
  tier A, 53 B, 101 C; 213 steps), from the Messenian wars to Charlemagne's
  Avar war; a curated range "Europe and the Maghreb before 800" over Europe
  west of Russia (Crimea, Iceland and the Atlantic islands included) and the
  Maghreb with its Sahara, with 493 border events in four regional files; 64
  polities (61 that hold land) and 34 war actors; 41 peoples, with the
  Scythians, Sámi, Finns, Ests and Slavs carried back before 800. Most of
  Europe north of the Alps has no owner before Rome (peoples as heat marks).
  The Maghreb, which belonged to Rome's and Carthage's world, is part of it;
  Russia waits for Wave 21 and the Caucasus for Wave 19. The regional files
  replace Wave 17's interim events in events/world.yaml for Iberia,
  Septimania, Ifriqiya and Libya. Wessex and Dál Riata are `england` and
  `scotland` under their early names; the Saxon wars' Frankish side holds
  land before 800.*
- [x] Wave 19: Iran and Central Asia. *Done: 60 wars (6 tier A, 24 B, 30
  C; 72 steps), from the Ur III wars in the Zagros to the Khazar invasion of
  799; a curated range "Iran, Central Asia and the Caucasus before 800" over
  Iran, Afghanistan, the five Central Asian republics, Georgia, Armenia,
  Azerbaijan and the northern Caucasus, with 161 border events in three
  regional files; 25 polities (24 that hold land) and 7 war actors; 13
  peoples, with the Lullubi, Scythians and Sarmatians carried into the
  region. The regional files replace the interim caliphate events in
  events/world.yaml, which keeps them only for Balochistan until Wave 20. Iberia (Kartli) is `georgia`
  under its early name, the Abasgian principality `abkhazian-kingdom`, the
  kings of Anshan `achaemenid-empire` before 550 BCE; the drafted kingdoms
  of Kapisa and Zunbil are merged into `kabul-shahis` and `zunbils`. Left
  for Wave 21: keyframe 700 calls Tang China "Sui Empire", so the Tang side
  of the battle of Talas holds no land.*
- [x] Wave 20: South Asia. *Done: 36 wars (5 tier A, 12 B, 19 C; 57
  steps), from the battle of the ten kings (as the Rigveda tells it) to the
  Rashtrakuta overthrow of the Chalukyas, with Alexander's Indian campaign,
  Samudragupta's campaigns, the Huna invasions, the Chalukya–Pallava wars
  and the Umayyad conquest of Sindh as stories; a curated range "South Asia
  before 800" over the atoms of the range from 800, with 167 border events
  in three regional files, the first owners the kingdoms of about 600 BCE;
  44 polities, all holding land, and 1 war actor; 5 peoples (the Indus
  civilisation, the Vedic tribes, the Abhiras, the forest peoples of central
  India and the Vedda), and the Andamanese carried back to 3000 BCE.
  events/world.yaml is empty again. Eleven drafted polities are merged into
  curated ones (the Satavahanas, Vishnukundinas, Sinhala kingdom, Kashmir,
  Panchala, Harsha's empire, Gauda, Kalinga, the Western Satraps, the
  Maitrakas and Sindh); the Cholas and Cheras get earlier names before the
  year 800. Kerala, the Maldives, Manipur, Saurashtra and upper Punjab now
  have no owner until a record shows a ruler: the Pratiharas in
  Saurashtra about 810, the Chera Perumals about 844, the Maldives' queen in
  851 (Sulayman), the Shahis in Lahore about 999 and Manipur's Kiyamba in
  1467.*
- [x] Wave 21: China, Korea, Japan and the steppe. *Done: 127 wars (11
  tier A, 59 B, 57 C; 204 steps), from Wu Ding's campaigns to the Tang–Tibetan
  war of 786, with the Zhou conquest of the Shang, the Wu–Yue wars,
  Changping, Qin's wars of unification, the Chu–Han contention, the
  Han–Xiongnu war, Red Cliffs, the Goguryeo–Sui and Goguryeo–Tang wars, the
  transition from Sui to Tang and the An Lushan rebellion as stories; a
  curated range "East Asia and northern Eurasia before 800" over 324 atoms
  (China, Taiwan, Mongolia, Korea, Japan, Kazakhstan and Russia east of
  Ukraine and Belarus, without the North Caucasus), with 359 border events
  in four regional files, the first owner the Shang from about 1600 BCE;
  83 polities, 79 of them holding land, and 28 war actors, 7 of them
  holding land (the regimes of 617–628 and An Lushan's Yan); 56 peoples and
  cultures, and the Formosans, Emishi, Ainu, Mohe, Merya, Mordvins and the
  Yuezhi of Gansu carried back before 800. Wave 19's Zhetysu, Talas and
  Chach get the Wusun and Kangju. Twelve drafted polities are merged into
  curated ones (the Zhou, Han, Nanyue, Minyue, Jin, Northern Wei, Sui,
  Nanzhao, Goguryeo, Baekje, the Rouran and the Tibetan Empire); Silla,
  Balhae, Japan, the Tang and Volga Bulgaria get earlier names before 800,
  and ten events (now in southeast-asia-before-800.yaml) hand the Red River
  delta from each Chinese dynasty to the next. Liaodong has no owner until
  Balhae takes it (about 820); Liaoxi, Rehe and the Khitan lands of Inner
  Mongolia keep the Khitan and Kumo Xi heat marks until Abaoji becomes khagan
  (907); the Kimeks are a heat mark from 821 and a khaganate from about 880,
  and the Oghuz a heat mark from the Syr Darya to Mangyshlak.*
- [x] Wave 22: Africa. *Done: 31 wars (1 tier A, 8 B, 22 C; 25 steps), from
  the Early Dynastic raids into Nubia to the Makurian invasion of Egypt
  (c. 748), with the New Kingdom conquest of Kush as a story; a curated range
  "Africa before 800" over 825 atoms (Africa south of Egypt and the Maghreb,
  with Madagascar and the islands, not overseas France), with 16 border
  events in two regional files: Kerma, Egypt to Napata, Kush, D'mt, Aksum,
  Nobadia, Makuria and Alwa on the Nile and in the Horn, and Ghana from
  about 790, its first written record; the rest of Africa has no owner
  before 800. 3 polities that hold land and 5 war actors; 27 peoples and
  cultures, and the Beja carried back to about 350. The drafted Empire of
  Ghana and Damot (D'mt) are merged into `ghana-empire` and `dmt`. Kanem
  and Gao start about 872, at their first written record (since the work
  on the jump at 800 below).
  The Nubian Nile is two atoms, so the Middle Kingdom forts and the union of
  Nobadia and Makuria are told in notes, not drawn.*
- [x] Wave 23: the Americas (Oceania has next to no record before 800 and
  keeps its drafted map). *Done: 29 wars (1 tier A, 12 B, 16 C; 34 steps),
  from the Cerro Sechín carvings to the destruction of Cancuén, with the
  Dos Pilas–Tikal war as a story; a curated range "The Americas before 800"
  over 699 atoms (North America without Hawaii, the Caribbean, Central and
  South America, not Rapa Nui, Guadeloupe, Martinique, French Guiana or the
  Dutch islands of Bonaire, Sint Eustatius and Saba), with
  34 border events in three regional files: Monte Albán, the Mixtec
  kingdoms, Teotihuacan, El Mirador, Kaminaljuyu, Tikal, Kaanul, Caracol,
  Copán, Quiriguá, Cobá, Xochicalco and Cacaxtla in Mesoamerica, Moche,
  Wari and Tiwanaku in the Andes; North America and the Caribbean have no
  owner before 800. 14 polities that hold land and 10 Maya kingdoms as war
  actors; 67 peoples and cultures, and six peoples of North America carried
  back. Maya dates use the GMT correlation 584285 in the Gregorian
  calendar. The drafted Zapotec and the two drafted Maya fills are merged
  into `monte-alban` and `maya-city-states`. Since the work on the jump at
  800 below, each Maya kingdom runs on to its own end (Quiriguá about 810
  to Cobá about 1000), Xochicalco and Cacaxtla end about 900, the Mixteca
  stays Mixtec, the Muisca Confederation is drawn from about 1450 (with the
  Muisca chiefdoms as a heat mark from about 800) and the Chachapoya are a
  heat mark.*
- [x] Words that say "800": the subtitle, README, GLOSSARY and the curated
  ranges in CONTENT_GUIDE.md, as the content arrives. *Done: the English
  subtitle and description, README, GLOSSARY, CONTRIBUTING and package.json
  say 3000 BCE, and the curated ranges table got its 3000 BCE–800 ranges
  wave by wave; the French and Swedish subtitle and description wait for
  the translations.*
- [x] No jump at 800. *Done 2026-12-07: the map before 800 and the map from
  800 were written apart, and 1,233 of 5,211 atoms changed owner on
  1 January 800 though nothing happened on that day. Region by region
  (Scandinavia first, then the Frankish realm, the Balkans and the east,
  the Maghreb and western Asia, the steppe with South and East Asia,
  Southeast Asia, and Africa, the Americas and Oceania) each change was
  moved to the dated, sourced event it belongs to, merged away or dropped;
  no owner changes on 1 January 800 now (the opening "About 800" events of
  the ranges from 800 still describe the map, but hand over nothing). Broad
  marks ("Scandinavian peoples", "Slavs", "Polabian Slavs", "Dayak",
  "Lumad") gave way to the peoples the sources name, each from its first
  record; groups drawn as polities that fail the state test
  (`slavic-tribes`, `barangay-polities`, `guanches`, `khoisan`,
  `oghuz-turks`) now have no owner, with heat marks where a source names a
  people; the same realm under two ids (`frankish-kingdom` and
  `carolingian`, `chen-la` and `cambodia`) became one. No translations: the
  new text is in English only.*
- [x] Heat marks off owned land. *Done 2026-12-07: heat marks lay over land
  a polity held: 1,773 pairs of a people and an atom, by over 300 km² each
  (1,167 overlaps of a mark's range with one polity's fill). Each mark now
  ends when its people lost control of the land, or is cut back to the land
  they still held, on the date of the event that took it. 520 pairs are
  left (449 overlaps), of three kinds: a fill from an agreed line over land
  the people still held, which the guide allows; a fill larger than the
  land the polity held, which is wrong until the atoms are split; and a
  draft or the 1240 border event that draws a conquest before it happened.
  The peoples file headers, or CONTENT_GUIDE.md for the Americas, name most
  of them. On the way, land between the Elbe and the Tatra with neither an
  owner nor a mark gets one from a sourced date (the Wilzi and then the
  Hevelli on the Havel, the Slavs of Nitra about 827–833), Farther
  Pomerania is in Wartislaw I's duchy from 1121, East Frisia, Vienna and the
  Burgenland follow dated events, the Kayan of Borneo have a mark from
  1824, and 30 polities whose first seat was on 1 January 800 now have the
  seats their sources name before it. English only: 71 French and Swedish
  texts whose English changed were pruned, and show in English until they
  are translated again.*
- [x] Fills larger than the land held. *Done 2026-12-07: the follow-ups of
  the pass above. Where a polity's fill took in a whole atom it held only in
  part, the atom is split or left with no owner, and the polity gets land
  only from a sourced event; the rest lies under the people's heat mark. In
  Sápmi, on the middle Volga, in Bashkiria and in Yakutia a polity holds
  only the land its towns, forts, churches and courts, or a treaty, gave
  it, since tribute or tax alone does not make land a polity's: the
  mountains of Sápmi wait for the Treaty of Strömstad (1751) and the Kola
  inland for 1826, the Meadow Mari for 1585, Bashkiria for 1557, and the
  Sakha country for May 1642, with the Lena valley Russian from 1632. The
  Khasi, Jaintia and Garo hills (1833, 1835, 1873), the Nandi hills (1906)
  and the interiors of North Borneo and Sarawak (about 1885–1915) follow on
  the dates their sources give. Before 800, Lower Nubia
  has no owner until Senusret I, the Zagros of the Uxians and Cossaeans
  none under the Achaemenids, the Karakum and Kyzylkum none until the
  Abbasids, and the Greek cities of the Black Sea hold only their own land.
  The Panduvamshis of Sirpur and the Somavamshis of Kosala are two polities,
  not one renamed on 1 January 800. Lusatia has one owner on both banks of
  the Neisse from 963 to 1815 (Poland 1002–1005 and 1007–1031). Each seat
  in capitals.yaml has one record under one id (74 periods showed two or
  more seats; 25 do now, each a real second seat), and Leon II moves the
  Abkhazian capital to Kutaisi in 790. 475 pairs of a people and an atom are
  left (from 520); the peoples file headers name those that stay on a fill
  with no source for a split, such as the Dahae, the Isaurians of Rough
  Cilicia and the Sámi of the southern mountains. English only: 38 French
  and Swedish texts whose English changed were pruned, and show in English
  until they are translated again.*

## Later

- [ ] Phase 4 in French and Swedish: the wars, polities, peoples and border
  notes from 3000 BCE to 800, and the subtitle and description, in one go.
- [x] Step bodies of the new waves in French and Swedish. *Done 2026-12-03:
  every war's texts (bodies, facts, markers, legend labels) are now in
  French and Swedish, translated by agents in 32 batches per language with
  a checker for missing keys and placeholders. Fixed on the way: about 700
  French legend labels, Swedish labels that named the wrong side, and
  French protectorates called “protecteur”.*
- [x] Keep the map quick as it grows. *Done 2026-12-05, measured in headless
  Brave with 1,740 wars (a phone: 390 px wide, CPU four times slower). The
  cost of moving the map comes from its geometry, not from the number of
  wars. The list of states on the map now waits until the year slider
  stops, like the labels: a year while scrubbing took 43 ms on a desktop
  and 155 ms on the phone, now 33 and 79. While the globe moves, the relief
  and the heat marks are worked out on canvases of at most 60,000 pixels
  and the heat marks are blurred once each way instead of three times:
  zoomed out, a frame took 50 ms on a desktop, now 38. The relief loads
  after the rest of the world and the heat marks, so it is no longer part
  of the first load: en 1.04 → 0.68 MB gzip, fr and sv 1.12 → 0.76. Then,
  for turning the globe on the phone: while it moves, the atoms of each
  colour are filled as one shape per 30° tile (merged in slices of idle
  time once the map settles), arcs are projected only when they are drawn,
  and the test for which arcs are on screen no longer takes an arc cosine.
  Work per move on the phone 57 → 36 ms at the home view and 93 → 42 ms
  zoomed out; on a desktop 19 → 13 and 37 → 18.*
- Review the French texts of waves 1–6 (marked as machine-translated):
  some names and words are wrong (“Ostension”, “Une Corogne”).
- A custom domain, if wanted.

## Open decisions

- **The name.** Decided 2026-11-27: the project is now "World at War" and the
  repository is `world-at-war`, at https://matsakelarsson.github.io/world-at-war/.
  The old `europe-at-war` Pages address no longer works (GitHub Pages does not
  redirect it).
