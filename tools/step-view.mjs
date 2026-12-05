// A war step's view: the box of the map it opens on, in km of the step's own
// projection (tools/projection.mjs, localProjection). The build turns it into
// [lon, lat, width km, height km] (boxView).
import { labelReach, labelWidth } from '../site/lists.js';

/** The map a step's view is fitted to, in CSS px: the story layout's usual map. */
export const MAP_PX = [645, 540];
/** Room for the zoom buttons, in px, at the top right of the map. */
export const ZOOM_BUTTONS_PX = 48;

/**
 * The view box [x, y, w, h] in km, or null when there is nothing to show.
 *   view     the step's `view` as written: { center, size } or two corners, or nothing
 *   points   everything the step shows, projected to km
 *   markers  [{ ll, lp, name }]: names reach out from their markers
 *   project  [lon, lat] -> km
 * Without a view, the box takes in every point with a margin (at least
 * 260 km a side), then grows so that every marker name fits, measured at the
 * scale the box gets on the usual map, and clear of the zoom buttons.
 */
export function stepView(view, points, markers, project) {
  if (view?.center) { const c = project(view.center); const [vw, vh] = view.size; return [c[0] - vw / 2, c[1] - vh / 2, vw, vh]; }
  if (Array.isArray(view) && view.length === 2) { const a = project(view[0]), b = project(view[1]); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; }
  if (!points.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const w0 = Math.max(x1 - x0, 260), h0 = Math.max(y1 - y0, 260), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let box = [cx - w0 * 0.62, cy - h0 * 0.62, w0 * 1.24, h0 * 1.24];
  for (let pass = 0; pass < 2; pass++) {
    const kmPx = Math.max(box[2] / MAP_PX[0], box[3] / MAP_PX[1]);
    let [bx0, by0] = box, bx1 = box[0] + box[2], by1 = box[1] + box[3];
    for (const m of markers) {
      const [mx, my] = project(m.ll);
      const [l, r0, t, b] = labelReach(m.lp, labelWidth((m.name || '').length));
      const r = r0 + ((my - box[1]) / box[3] < 0.3 ? ZOOM_BUTTONS_PX : 0);
      bx0 = Math.min(bx0, mx + l * kmPx); bx1 = Math.max(bx1, mx + r * kmPx); by0 = Math.min(by0, my + t * kmPx); by1 = Math.max(by1, my + b * kmPx);
    }
    box = [bx0, by0, bx1 - bx0, by1 - by0];
  }
  return box;
}
