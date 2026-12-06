// The year dial: a wheel seen face on with only the top of it showing, for
// moving through the years one at a time (ROADMAP.md, Phase 4). Years run round
// the rim; turning the wheel brings years up over one edge, past the marker at
// the top and under the other edge. The long slider below it is for big jumps.
//
//   const dial = new YearDial(canvas, { start, end, format, onTurn });
//   dial.setBars([{ a, b }]); dial.setYear(1648, { animate: true }); dial.resize();
//
// Drag sideways, flick (it keeps turning and slows down), swipe sideways on a
// trackpad, or use the arrow keys. The dial works on the number line of
// site/dates.js (no year 0) and reports whole years as historians count them.
// Later years are on its right in every writing direction, as on a clock face,
// and its arrow keys follow what it shows: ArrowRight is a year later.
import { yearAt, yearNumber } from './dates.js';

/** Years in view along the arc, and the angle the arc spans (a flat arc). */
export const DIAL_YEARS = 100;
const ANGLE = (80 * Math.PI) / 180;
const LABEL_ROOM = 26;   // from the rim out to the labels' outer edge
const BAR_ROOM = 33;     // from the rim in to the war bars' inner edge
const LANES = 5;
const LABEL_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];

/** The dial's shape for a canvas `width` pixels wide: radii, centre, height and pixels per year along the rim. */
export function dialGeometry(width, years = DIAL_YEARS, angle = ANGLE) {
  const half = angle / 2;
  const outer = (width / 2 - 4) / Math.sin(half);
  const r = outer - LABEL_ROOM, inner = r - BAR_ROOM;
  const cx = width / 2, cy = outer + 4;
  return { width, height: Math.ceil(cy - inner * Math.cos(half) + 6), r, inner, cx, cy, half, angle, years, perYear: (r * angle) / years };
}

/**
 * Which years get a small tick, a larger one and a label, for `perYear`
 * pixels per year: steps in years as historians count them, so 480 BCE and
 * 1480 both count as multiples of 10.
 */
export function dialSteps(perYear) {
  const minor = [1, 5, 10, 50, 100].find((n) => n * perYear >= 4) || 100;
  const label = LABEL_STEPS.find((n) => n * perYear >= 64) || 1000;
  const major = [label / 2, label].find((n) => n >= minor && Number.isInteger(n / minor));
  return { minor, major, label };
}

const multipleOf = (year, n) => Math.abs(year) % n === 0;

export class YearDial {
  constructor(canvas, { start, end, format, onTurn }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.start = yearNumber(start); this.end = yearNumber(end);
    this.format = format; this.onTurn = onTurn;
    this.at = this.end;   // where the wheel stands, on the number line, fractional while it turns
    this.year = end;      // the whole year it shows
    this.bars = [];
    this.raf = 0;
    this.wheelEnd = 0;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    this.listen();
  }

  /** Change the years the dial runs over (the content's first date may change). */
  setRange(start, end) {
    this.start = yearNumber(start); this.end = yearNumber(end);
    this.canvas.setAttribute('aria-valuemin', start);
    this.canvas.setAttribute('aria-valuemax', end);
  }

  /** War bars, [{ a, b }] in years as historians count them; each gets a lane round the rim. */
  setBars(bars) {
    const lanes = [];
    this.bars = bars.map(({ a, b }) => ({ a: yearNumber(a), b: yearNumber(b) })).sort((p, q) => p.a - q.a).flatMap((w) => {
      let lane = lanes.findIndex((last) => last < w.a - 1);
      if (lane < 0) { lane = lanes.length; lanes.push(w.b); } else lanes[lane] = w.b;
      return lane < LANES ? [{ ...w, lane }] : [];
    });
    this.draw();
  }

  /** Fit the dial to its box; call when the box changes size. */
  resize() {
    const width = this.canvas.parentElement.clientWidth;
    if (!width) return;
    this.geo = dialGeometry(width);
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(this.geo.height * dpr);
    this.canvas.style.height = this.geo.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  /** Show a year: turn to it in a short animation if it is near, else at once. */
  setYear(year, { animate = true } = {}) {
    this.year = year;
    this.describe();
    const to = yearNumber(year);
    if (animate && Math.abs(to - this.at) <= DIAL_YEARS && to !== this.at) this.spinTo(to, 220);
    else { this.stop(); this.at = to; this.draw(); }
  }

  describe() {
    this.canvas.setAttribute('aria-valuenow', this.year);
    this.canvas.setAttribute('aria-valuetext', this.format(this.year));
  }

  /** Stop any turning, coasting or settling, so the dial reports nothing more. */
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.wheelEnd); }

  // The wheel turned by hand (or coasting): move it, and report a new whole year.
  turnTo(at, scrub) {
    this.at = Math.max(this.start, Math.min(this.end, at));
    const year = yearAt(Math.round(this.at));
    if (year !== this.year) { this.year = year; this.describe(); this.onTurn(year, { scrub }); }
    this.draw();
  }

  // Animations time themselves from their first frame: an event's time can be
  // later than the next frame's, which would start them backwards.
  spinTo(to, ms) {
    this.stop();
    const from = this.at;
    let t0 = null;
    const step = (now) => {
      t0 ??= now;
      const k = Math.min(1, (now - t0) / ms);
      this.at = from + (to - from) * (1 - Math.pow(1 - k, 3));
      this.draw();
      this.raf = k < 1 ? requestAnimationFrame(step) : 0;
    };
    this.raf = requestAnimationFrame(step);
  }

  // After a flick the wheel keeps turning, slows down and settles on a year.
  coast(speed) {
    this.stop();
    let last = null;
    const step = (now) => {
      const dt = Math.max(0, Math.min(50, now - (last ?? now))); last = now;
      speed *= Math.exp(-dt / 325);
      const before = this.at;
      this.turnTo(this.at + speed * dt, true);
      // Stop when slow enough, or at an end of the timeline (it moved no further).
      if (Math.abs(speed) < 0.003 || (dt > 0 && this.at === before)) { this.raf = 0; this.settle(); return; }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  settle() {
    const to = Math.round(this.at);
    this.spinTo(to, 140);
    this.year = yearAt(to); this.describe();
    this.onTurn(this.year, { scrub: false });
  }

  listen() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      if (!this.geo) return;
      this.stop();
      c.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, samples: [{ t: e.timeStamp, at: this.at }] };
      c.classList.add('turning');
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.x = e.clientX;
      this.turnTo(this.at - dx / this.geo.perYear, true);
      drag.samples.push({ t: e.timeStamp, at: this.at });
      while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
    });
    const release = (e) => {
      if (!drag) return;
      const s = drag.samples, a = s[0], b = s[s.length - 1];
      drag = null;
      c.classList.remove('turning');
      const speed = b.t > a.t && e.timeStamp - b.t < 60 ? (b.at - a.at) / (b.t - a.t) : 0; // years per ms
      if (Math.abs(speed) * 16 > 0.4) this.coast(speed); else this.settle();
    };
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    // A sideways swipe turns the wheel; an up-and-down one scrolls the page as usual.
    c.addEventListener('wheel', (e) => {
      if (!this.geo || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      this.stop();
      this.turnTo(this.at + (e.deltaX * (e.deltaMode === 1 ? 16 : 1)) / this.geo.perYear, true);
      this.wheelEnd = setTimeout(() => this.settle(), 140);
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
      // From the year shown, not from where a spin has got to.
      const to = step ? yearNumber(this.year) + step : e.key === 'Home' ? this.start : e.key === 'End' ? this.end : null;
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      const n = Math.max(this.start, Math.min(this.end, to));
      this.spinTo(n, 160);
      this.year = yearAt(n); this.describe();
      this.onTurn(this.year, { scrub: false });
    });
  }

  draw() {
    const g = this.geo, ctx = this.ctx;
    if (!g) return;
    const { r, cx, cy, half, angle, years, perYear } = g;
    const style = getComputedStyle(this.canvas);
    const muted = style.getPropertyValue('--muted').trim(), line = style.getPropertyValue('--line').trim(), accent = style.getPropertyValue('--accent').trim();
    const shown = yearNumber(this.year);
    ctx.clearRect(0, 0, g.width, g.height);
    const ang = (n) => ((n - this.at) / years) * angle;
    const at = (phi, rho) => [cx + rho * Math.sin(phi), cy - rho * Math.cos(phi)];
    const clampA = (a) => Math.max(-half - 0.05, Math.min(half + 0.05, a));
    // The rim, only where there are years.
    const a0 = clampA(ang(this.start)), a1 = clampA(ang(this.end + 1));
    ctx.lineWidth = 2; ctx.strokeStyle = line; ctx.setLineDash([]);
    if (a1 > a0) { ctx.beginPath(); ctx.arc(cx, cy, r, a0 - Math.PI / 2, a1 - Math.PI / 2); ctx.stroke(); }
    // Ticks and labels.
    const { minor, major, label } = dialSteps(perYear);
    ctx.font = `11.5px ${style.getPropertyValue('--body').trim() || 'sans-serif'}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = muted; ctx.fillStyle = muted; ctx.lineWidth = 1;
    const lo = Math.max(this.start, Math.ceil(this.at - years * 0.6)), hi = Math.min(this.end, Math.floor(this.at + years * 0.6));
    for (let n = lo; n <= hi; n++) {
      const year = yearAt(n);
      if (!multipleOf(year, minor)) continue;
      const phi = ang(n), isLabel = multipleOf(year, label);
      const len = isLabel ? 9 : multipleOf(year, major) ? 6.5 : 3.5;
      ctx.globalAlpha = isLabel ? 0.75 : 0.45;
      const [x1, y1] = at(phi, r + 1), [x2, y2] = at(phi, r + 1 + len);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (isLabel) {
        const text = this.format(year), [lx, ly] = at(phi, r + 19), w = ctx.measureText(text).width / 2 + 2;
        if (lx - w >= 0 && lx + w <= g.width) { ctx.globalAlpha = 1; ctx.fillText(text, lx, ly); }
      }
    }
    // War bars inside the rim; those going on in the year shown in the accent colour.
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (const w of this.bars) {
      if (w.b + 1 < this.at - years * 0.6 || w.a > this.at + years * 0.6) continue;
      const b0 = clampA(ang(w.a)), b1 = clampA(ang(w.b + 1));
      const on = w.a <= shown && w.b >= shown;
      ctx.strokeStyle = on ? accent : muted; ctx.globalAlpha = on ? 1 : 0.32;
      ctx.beginPath(); ctx.arc(cx, cy, r - 8 - w.lane * 5, b0 - Math.PI / 2, Math.max(b1, b0 + 0.004) - Math.PI / 2); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    // Fade out towards the edges, where the years go under.
    const fade = angle * 0.12, turn = (a) => (a < 0 ? 1 + a / (2 * Math.PI) : a / (2 * Math.PI));
    const mask = ctx.createConicGradient(-Math.PI / 2, cx, cy);
    mask.addColorStop(0, '#000'); mask.addColorStop(turn(half - fade), '#000'); mask.addColorStop(turn(half), 'rgb(0 0 0 / 0)');
    mask.addColorStop(turn(-half), 'rgb(0 0 0 / 0)'); mask.addColorStop(turn(-half + fade), '#000'); mask.addColorStop(1, '#000');
    ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = mask; ctx.fillRect(0, 0, g.width, g.height);
    ctx.globalCompositeOperation = 'source-over';
    // The marker at the top.
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - r + 1); ctx.lineTo(cx, cy - (r - 8 - (LANES - 1) * 5 - 4)); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(cx - 5.5, cy - r - 12); ctx.lineTo(cx + 5.5, cy - r - 12); ctx.lineTo(cx, cy - r - 2); ctx.closePath(); ctx.fill();
  }
}
