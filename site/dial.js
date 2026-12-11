// A dial: a wheel seen face on with only the top of it showing, for moving
// along a number line. Numbers run round the rim; turning the wheel brings them
// up over one edge, past the marker at the top and under the other edge.
// The year dial (site/year-dial.js) is one, snapping to whole years; a battle
// site turns one through battle time without snapping. The file stands alone
// and is served to the battle sites as shared/v1/dial.js: keep its interface.
//
//   const dial = new Dial(canvas, { start, end, visible, snap, steps, format, onTurn });
//   dial.setBars([{ a, b }]); dial.setValue(v, { animate: true }); dial.resize();
//
// Drag sideways, flick (it keeps turning and slows down), swipe sideways on a
// trackpad, or use the arrow keys. Larger numbers are on its right in every
// writing direction, as on a clock face, and ArrowRight goes up.
//
// Options:
//   start, end   the ends of the line, as values
//   visible      how many units the arc shows (100 years; 180 minutes)
//   snap         1 to settle on whole units and report only those; 0 to report
//                every position while it turns and stay where it is let go
//   barEnd       added to a bar's end: 1 when bars are inclusive whole units
//   keys         { small, big }: the arrow and Page keys' steps, in units
//   steps        (perUnit) => { minor, major, label }: which units get ticks
//   format       (value) => the label of a value
//   onTurn       (value, { scrub }) => …; scrub is true while it turns
// A subclass maps its values onto the dial's line with toNumber and toValue,
// and says which values are multiples of a step with isMultiple.

const ANGLE = (80 * Math.PI) / 180;   // the angle the arc spans (a flat arc)
const LABEL_ROOM = 26;   // from the rim out to the labels' outer edge
const BAR_ROOM = 33;     // from the rim in to the bars' inner edge
const LANES = 5;

/** The dial's shape for a canvas `width` pixels wide and `units` in view: radii, centre, height and pixels per unit along the rim. */
export function dialShape(width, units, angle = ANGLE) {
  const half = angle / 2;
  const outer = (width / 2 - 4) / Math.sin(half);
  const r = outer - LABEL_ROOM, inner = r - BAR_ROOM;
  const cx = width / 2, cy = outer + 4;
  return { width, height: Math.ceil(cy - inner * Math.cos(half) + 6), r, inner, cx, cy, half, angle, units, perUnit: (r * angle) / units };
}

export class Dial {
  constructor(canvas, { start, end, visible = 100, snap = 1, barEnd = 1, keys = { small: 1, big: 10 }, steps, format, onTurn }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.visible = visible; this.snap = snap; this.barEnd = barEnd; this.keys = keys;
    this.steps = steps; this.format = format; this.onTurn = onTurn;
    this.start = this.toNumber(start); this.end = this.toNumber(end);
    this.at = this.end;   // where the wheel stands, on the line, fractional while it turns
    this.value = end;     // the value it shows
    this.bars = [];
    this.raf = 0;
    this.wheelEnd = 0;
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    this.listen();
  }

  /** A value's place on the dial's line, and back; a subclass may map them (years have no 0). */
  toNumber(value) { return value; }
  toValue(n) { return n; }
  /** Whether the value at whole number `n` is a multiple of a step `k`. */
  isMultiple(n, k) { return Math.abs(this.toValue(n)) % k === 0; }

  /** The value at a place on the line: whole when snapping. */
  valueAt(at) { return this.snap ? this.toValue(Math.round(at)) : this.toValue(at); }

  /** Change the values the dial runs over. */
  setRange(start, end) {
    this.start = this.toNumber(start); this.end = this.toNumber(end);
    this.canvas.setAttribute('aria-valuemin', start);
    this.canvas.setAttribute('aria-valuemax', end);
  }

  /** Bars, [{ a, b }] as values; each gets a lane round the rim. */
  setBars(bars) {
    const lanes = [];
    this.bars = bars.map(({ a, b }) => ({ a: this.toNumber(a), b: this.toNumber(b) })).sort((p, q) => p.a - q.a).flatMap((w) => {
      let lane = lanes.findIndex((last) => last < w.a - this.barEnd);
      if (lane < 0) { lane = lanes.length; lanes.push(w.b); } else lanes[lane] = w.b;
      return lane < LANES ? [{ ...w, lane }] : [];
    });
    this.draw();
  }

  /** The shape for a width; a subclass may keep its own geometry. */
  shape(width) { return dialShape(width, this.visible); }

  /** Fit the dial to its box; call when the box changes size. */
  resize() {
    const width = this.canvas.parentElement.clientWidth;
    if (!width) return;
    this.geo = this.shape(width);
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(this.geo.height * dpr);
    this.canvas.style.height = this.geo.height + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  /** Show a value: turn to it in a short animation if it is near, else at once. */
  setValue(value, { animate = true } = {}) {
    this.value = value;
    this.describe();
    const to = this.toNumber(value);
    if (animate && Math.abs(to - this.at) <= this.visible && to !== this.at) this.spinTo(to, 220);
    else { this.stop(); this.at = to; this.draw(); }
  }

  describe() {
    this.canvas.setAttribute('aria-valuenow', this.value);
    this.canvas.setAttribute('aria-valuetext', this.format(this.value));
  }

  /** Stop any turning, coasting or settling, so the dial reports nothing more. */
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.wheelEnd); }

  // The wheel turned by hand (or coasting): move it, and report a new value.
  turnTo(at, scrub) {
    this.at = Math.max(this.start, Math.min(this.end, at));
    const value = this.valueAt(this.at);
    if (value !== this.value) { this.value = value; this.describe(); this.onTurn(value, { scrub }); }
    this.draw();
  }

  // Animations time themselves from their first frame: an event's time can be
  // later than the next frame's, which would start them backwards. With
  // `report`, every frame reports where the wheel is (a dial that does not snap).
  spinTo(to, ms, report = false) {
    this.stop();
    const from = this.at;
    let t0 = null;
    const step = (now) => {
      t0 ??= now;
      const k = Math.min(1, (now - t0) / ms);
      const at = from + (to - from) * (1 - Math.pow(1 - k, 3));
      if (report) this.turnTo(at, k < 1); else { this.at = at; this.draw(); }
      this.raf = k < 1 ? requestAnimationFrame(step) : 0;
    };
    this.raf = requestAnimationFrame(step);
  }

  // After a flick the wheel keeps turning, slows down and settles.
  coast(speed) {
    this.stop();
    let last = null;
    const step = (now) => {
      const dt = Math.max(0, Math.min(50, now - (last ?? now))); last = now;
      speed *= Math.exp(-dt / 325);
      const before = this.at;
      this.turnTo(this.at + speed * dt, true);
      // Stop when slow enough, or at an end of the line (it moved no further).
      if (Math.abs(speed) < 0.003 * (this.visible / 100) || (dt > 0 && this.at === before)) { this.raf = 0; this.settle(); return; }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  // A snapping dial eases onto the nearest whole unit; one that does not stays.
  settle() {
    if (this.snap) {
      const to = Math.round(this.at);
      this.spinTo(to, 140);
      this.value = this.toValue(to);
    } else {
      this.value = this.toValue(this.at);
    }
    this.describe();
    this.onTurn(this.value, { scrub: false });
  }

  listen() {
    const c = this.canvas;
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      if (!this.geo) return;
      this.stop();
      c.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, touch: e.pointerType !== 'mouse', samples: [{ t: e.timeStamp, at: this.at }] };
      c.classList.add('turning');
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.x = e.clientX;
      this.turnTo(this.at - dx / this.geo.perUnit, true);
      drag.samples.push({ t: e.timeStamp, at: this.at });
      while (drag.samples.length > 2 && e.timeStamp - drag.samples[0].t > 100) drag.samples.shift();
    });
    const release = (e) => {
      if (!drag) return;
      const s = drag.samples, a = s[0], b = s[s.length - 1];
      drag = null;
      c.classList.remove('turning');
      const speed = b.t > a.t && e.timeStamp - b.t < 60 ? (b.at - a.at) / (b.t - a.t) : 0; // units per ms
      if (Math.abs(speed) * 16 > 0.4 * (this.visible / 100)) this.coast(speed); else this.settle();
    };
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    // A finger held still while turning is a long-press to the phone: no menu.
    c.addEventListener('contextmenu', (e) => { if (drag?.touch || e.pointerType === 'touch') e.preventDefault(); });
    // A sideways swipe turns the wheel; an up-and-down one scrolls the page as usual.
    c.addEventListener('wheel', (e) => {
      if (!this.geo || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      this.stop();
      this.turnTo(this.at + (e.deltaX * (e.deltaMode === 1 ? 16 : 1)) / this.geo.perUnit, true);
      this.wheelEnd = setTimeout(() => this.settle(), 140);
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      const { small, big } = this.keys;
      const step = { ArrowRight: small, ArrowUp: small, ArrowLeft: -small, ArrowDown: -small, PageUp: big, PageDown: -big }[e.key];
      // From the value shown, not from where a spin has got to.
      const to = step ? this.toNumber(this.value) + step : e.key === 'Home' ? this.start : e.key === 'End' ? this.end : null;
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      const n = Math.max(this.start, Math.min(this.end, to));
      if (this.snap) {
        this.spinTo(n, 160);
        this.value = this.toValue(n); this.describe();
        this.onTurn(this.value, { scrub: false });
      } else {
        this.spinTo(n, 160, true);
        this.value = this.toValue(n); this.describe();
      }
    });
  }

  draw() {
    const g = this.geo, ctx = this.ctx;
    if (!g) return;
    const { r, cx, cy, half, angle, units, perUnit } = g;
    const style = getComputedStyle(this.canvas);
    const muted = style.getPropertyValue('--muted').trim(), line = style.getPropertyValue('--line').trim(), accent = style.getPropertyValue('--accent').trim();
    const shown = this.toNumber(this.value);
    ctx.clearRect(0, 0, g.width, g.height);
    const ang = (n) => ((n - this.at) / units) * angle;
    const at = (phi, rho) => [cx + rho * Math.sin(phi), cy - rho * Math.cos(phi)];
    const clampA = (a) => Math.max(-half - 0.05, Math.min(half + 0.05, a));
    // The rim, only where there are values.
    const a0 = clampA(ang(this.start)), a1 = clampA(ang(this.end + this.barEnd));
    ctx.lineWidth = 2; ctx.strokeStyle = line; ctx.setLineDash([]);
    if (a1 > a0) { ctx.beginPath(); ctx.arc(cx, cy, r, a0 - Math.PI / 2, a1 - Math.PI / 2); ctx.stroke(); }
    // Ticks and labels.
    const { minor, major, label } = this.steps(perUnit);
    ctx.font = `11.5px ${style.getPropertyValue('--body').trim() || 'sans-serif'}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeStyle = muted; ctx.fillStyle = muted; ctx.lineWidth = 1;
    const lo = Math.max(Math.ceil(this.start), Math.ceil(this.at - units * 0.6)), hi = Math.min(Math.floor(this.end), Math.floor(this.at + units * 0.6));
    for (let n = lo; n <= hi; n++) {
      if (!this.isMultiple(n, minor)) continue;
      const phi = ang(n), isLabel = this.isMultiple(n, label);
      const len = isLabel ? 9 : this.isMultiple(n, major) ? 6.5 : 3.5;
      ctx.globalAlpha = isLabel ? 0.75 : 0.45;
      const [x1, y1] = at(phi, r + 1), [x2, y2] = at(phi, r + 1 + len);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (isLabel) {
        const text = this.format(this.toValue(n)), [lx, ly] = at(phi, r + 19), w = ctx.measureText(text).width / 2 + 2;
        if (lx - w >= 0 && lx + w <= g.width) { ctx.globalAlpha = 1; ctx.fillText(text, lx, ly); }
      }
    }
    // Bars inside the rim; those covering the value shown in the accent colour.
    ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (const w of this.bars) {
      if (w.b + this.barEnd < this.at - units * 0.6 || w.a > this.at + units * 0.6) continue;
      const b0 = clampA(ang(w.a)), b1 = clampA(ang(w.b + this.barEnd));
      const on = w.a <= shown && (this.barEnd ? w.b >= shown : w.b > shown);
      ctx.strokeStyle = on ? accent : muted; ctx.globalAlpha = on ? 1 : 0.32;
      ctx.beginPath(); ctx.arc(cx, cy, r - 8 - w.lane * 5, b0 - Math.PI / 2, Math.max(b1, b0 + 0.004) - Math.PI / 2); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    // Fade out towards the edges, where the numbers go under.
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
