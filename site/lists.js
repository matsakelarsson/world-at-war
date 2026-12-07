// The fixed lists that the content, the build and the site share: the build
// accepts only these values (CONTENT_GUIDE.md), the site draws each of them,
// and style.css has a rule for each (tests/unit/lists.mjs checks it).

/** The inks a war side or a polity can be drawn in (style.css: --ink-<ink> and .side-<ink>). */
export const INKS = ['blue', 'red', 'purple', 'orange', 'green', 'teal', 'brown', 'magenta', 'gold', 'slate', 'navy', 'olive', 'none'];

/** The kinds of step marker, each with its glyph, drawn around (0, 0) in the side's ink. */
const MARKER_SHAPES = {
  battle: '<circle r="7" class="mfill"/><path d="M-3.1,-3.1L3.1,3.1M3.1,-3.1L-3.1,3.1" class="mglyph"/>',
  naval: '<circle r="7" class="mfill"/><path d="M-4.3,0.9H4.3L2.6,3.7H-2.6Z M-0.5,0.2V-4.6L3.5,0.2Z" class="mglyph-f"/>',
  siege: '<rect x="-6.5" y="-6.5" width="13" height="13" rx="2" class="mfill"/><path d="M-3.6,3.6V-1.4H-2.3V-3.3H-0.8V-1.4H0.8V-3.3H2.3V-1.4H3.6V3.6Z" class="mglyph-f"/>',
  held: '<rect x="-6.3" y="-6.3" width="12.6" height="12.6" rx="2" class="mhollow"/><path d="M-3.4,3.4V-1.3H-2.2V-3.1H-0.8V-1.3H0.8V-3.1H2.2V-1.3H3.4V3.4Z" class="mglyph-s"/>',
  taken: '<circle r="5" class="mfill"/>',
  event: '<circle r="6.2" class="mhollow"/><circle r="2.4" class="mfill" style="stroke:none"/>',
  treaty: '<rect x="-5.6" y="-5.6" width="11.2" height="11.2" transform="rotate(45)" class="mgold"/>',
  toll: '<circle r="7" class="mgold"/><path d="M-3.6,-1.3q1.8,-1.6 3.6,0t3.6,0M-3.6,1.9q1.8,-1.6 3.6,0t3.6,0" class="mglyph-g"/>',
  air: '<circle r="7" class="mfill"/><path d="M0,-4.4L1,-0.8L4.4,0.6V1.6L1,0.9L0.7,3L1.8,3.9V4.6L0,4.1L-1.8,4.6V3.9L-0.7,3L-1,0.9L-4.4,1.6V0.6L-1,-0.8Z" class="mglyph-f"/>',
  capital: '<circle r="3.2" class="mcap"/>',
};
export const MARKER_KINDS = Object.keys(MARKER_SHAPES);
/** A marker's glyph as SVG. */
export const markerShape = (kind) => MARKER_SHAPES[kind] ?? '<circle r="5" class="mfill"/>';

/**
 * The styles of a step area, and how each is drawn: 'hatch' in the side's ink
 * (.ov-hatch), 'own' with a look of its own (.ov-<style>), or 'line' (a front).
 */
export const AREA_STYLES = { occupied: 'hatch', gained: 'own', pledged: 'own', lost: 'own', outline: 'own', contested: 'hatch', front: 'line' };

/**
 * How a leg of a trip's journey went, and the class it is drawn with: by land
 * solid (.journey-land), by sea or river dashed (.journey-water).
 */
export const JOURNEY_BY = { land: 'journey-land', sea: 'journey-water', river: 'journey-water' };

/**
 * The symbols a map label can have before its name (content/labels.yaml,
 * `symbol`), each a glyph drawn around (0, 0): a mountain pass, the two
 * slopes facing each other, and a ford, water running across the way.
 */
const LABEL_SYMBOL_SHAPES = {
  pass: '<path d="M-5,-5.5Q-0.6,0 -5,5.5M5,-5.5Q0.6,0 5,5.5" class="sym-line sym-pass"/>',
  ford: '<path d="M-4.5,-1.4q2.25,-2 4.5,0t4.5,0M-4.5,2.4q2.25,-2 4.5,0t4.5,0" class="sym-line"/>',
};
export const LABEL_SYMBOLS = Object.keys(LABEL_SYMBOL_SHAPES);
export const labelSymbol = (symbol) => LABEL_SYMBOL_SHAPES[symbol];

/** The kinds of marsh area (content/marshes.yaml), each drawn with a texture of its own (site/globe.js). */
export const MARSH_KINDS = ['marsh', 'delta'];

/**
 * Where a marker's name goes: `lp` 'r' (the default), 'l', 't' or 'b' of the
 * marker. `x`, `y` place the text in px from the marker, `a` is its anchor.
 */
export function labelPlacement(lp) {
  if (lp === 'l') return { x: -11, y: 4, a: 'end' };
  if (lp === 't') return { x: 0, y: -12, a: 'middle' };
  if (lp === 'b') return { x: 0, y: 20, a: 'middle' };
  return { x: 11, y: 4, a: 'start' };
}
/** A marker name's width in px, for a name of n characters (11.5 px semibold, plus a margin). */
export const labelWidth = (n) => n * 6.6 + 8;
/**
 * How far a marker and its name of width `w` reach from the marker, in px:
 * [left, right, top, bottom]. A step's view makes room for it (tools/step-view.mjs).
 */
export function labelReach(lp, w) {
  if (lp === 'l') return [-11 - w, 14, -14, 14];
  if (lp === 't') return [-w / 2, w / 2, -26, 14];
  if (lp === 'b') return [-w / 2, w / 2, -14, 28];
  return [-14, 11 + w, -14, 14];
}

/**
 * The data a first visit fetches before it draws anything; index.html
 * preloads the same files (the build checks it).
 */
export const FIRST_DATA = { topo: 'data/atoms.topo.json', borders: 'data/borders.json', wars: 'data/wars.json', labels: 'data/labels.json' };
