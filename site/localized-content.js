// Visit only reader-facing fields. Route IDs, geometry, links, and sort dates
// stay in the source dataset.
const fieldsOf = (translate) => (item, keys) => {
  for (const key of keys) if (item[key] != null) item[key] = translate(item[key]);
};
const valuesOf = (translate) => (items) => {
  for (const key of Object.keys(items || {})) items[key] = translate(items[key]);
};

export function localizeWar(war, translate) {
  const fields = fieldsOf(translate), values = valuesOf(translate);
  fields(war, ['name', 'summary']);
  values(war.notes);
  for (const source of war.sources || []) fields(source, ['title']);
  for (const side of war.sides) fields(side, ['name', 'moves', 'success']);
  for (const step of war.steps) localizeStep(step, translate);
  return war;
}

// A step of a war, or a commander's trip.
function localizeStep(step, translate) {
  const fields = fieldsOf(translate), values = valuesOf(translate);
  fields(step, ['title', 'date']);
  values(step.body);
  for (const pair of step.facts) values(pair);
  if (step.link) fields(step.link, ['text']);
  for (const marker of step.markers) fields(marker, ['name', 'date', 'text']);
  for (const item of [...step.arrows, ...step.areas]) fields(item, ['label']);
  values(step.sideNames);
  values(step.moveNames);
}

// A catalogue entry: a war's name, plus (once its century is loaded) its
// summary, step titles and dates, and sources.
export function localizeCatalogue(war, translate) {
  war.name = translate(war.name);
  if (war.summary != null) war.summary = translate(war.summary);
  for (const step of war.steps || []) {
    step.t = translate(step.t);
    step.d = translate(step.d);
  }
  for (const source of war.sources || []) source.title = translate(source.title);
  return war;
}

// A commander: their name, and (in data/commanders/<id>.json) their summary,
// notes, the names of their trails and of the stops on them, their trips, and
// their sources.
export function localizeCommander(commander, translate) {
  commander.name = translate(commander.name);
  if (commander.summary != null) commander.summary = translate(commander.summary);
  if (commander.notes) commander.notes = commander.notes.map(translate);
  for (const trail of commander.trails || []) {
    if (trail.n) trail.n = translate(trail.n);
    for (const stop of trail.stops) if (stop.n) stop.n = translate(stop.n);
  }
  // Empty texts (a marker without a date) are left as they are.
  for (const trip of commander.trips || []) localizeStep(trip, (value) => (value === '' ? value : translate(value)));
  for (const source of commander.sources || []) source.title = translate(source.title);
  return commander;
}

export function localizeMap(borders, labels, translate) {
  for (const polity of borders.polities) {
    polity.name = translate('polities', polity.name);
    for (const name of polity.names || []) name[1] = translate('polities', name[1]);
  }
  // Peoples come in their own file (data/peoples.json), translated as a whole;
  // their names share the polities' dictionary (many are also war sides).
  for (const people of borders.peoples || []) {
    people.name = translate('polities', people.name);
    if (people.note) people.note = translate('peopleNotes', people.note);
  }
  // Colonial treaty lines travel with the peoples.
  for (const line of borders.lines || []) {
    line.name = translate('treatyLines', line.name);
    if (line.note) line.note = translate('treatyNotes', line.note);
  }
  // Commanders: the site's list has their names; the build also passes their
  // summaries, trails, trips and sources, which it translates into each language's
  // copy of data/commanders/<id>.json.
  for (const commander of borders.commanders || []) localizeCommander(commander, (value) => translate('commanders', value));
  // On the site, border notes are translated as their century loads.
  for (const row of borders.timeline || []) row.s = translate('borderSources', row.s);
  for (const label of labels.labels) label.t = translate('labels', label.t);
  for (const seat of labels.capitals || []) {
    seat.name = translate('capitals', seat.name);
    if (seat.role) seat.role = translate('capitalRoles', seat.role);
  }
}

export function translateText(dictionary, source) {
  return dictionary && Object.hasOwn(dictionary, source) ? dictionary[source] : source;
}
