/**
 * A sea in the manner of Hokusai, drawn from curves so that it can move: swells roll, and breakers rise,
 * curl over, throw out claws of foam and fall. Everything follows from the time, so any moment can be drawn.
 */

type Point = [x: number, y: number];
type Pen = CanvasRenderingContext2D;

const INK = "#10243a";
const FOAM = "#f8f1e0";
const SHADE = "#a9c6cf";
const DEEP = "#123a61";
const BLUE = "#25618f";
const PALE = "#b9d3d6";

export const SEA_SECONDS = 20;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (from: number, to: number, n: number) => {
  const k = clamp((n - from) / (to - from));
  return k * k * (3 - 2 * k);
};
/** The same "random" number for the same seed, so that nothing flickers from one frame to the next. */
const chance = (seed: number) => {
  const n = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return n - Math.floor(n);
};

function trace(pen: Pen, points: Point[]) {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.closePath();
}
function shape(pen: Pen, points: Point[], color: string) {
  trace(pen, points);
  pen.fillStyle = color;
  pen.fill();
}
function line(pen: Pen, points: Point[], color: string, width: number) {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.stroke();
}

// ---- foam
// In the print, foam is one white shape. Its edge is bitten into hooks that all curl the same way, and the same
// hook is drawn again and again inside it, each with a pale shadow underneath.

/** A curve through control points: a start, and then three more for every bend. */
function bend(points: Point[], steps: number): Point[] {
  const out: Point[] = [points[0]];
  for (let i = 0; i + 3 < points.length; i += 3) {
    const [a, b, c, d] = points.slice(i, i + 4);
    for (let n = 1; n <= steps; n++) {
      const s = n / steps;
      const u = 1 - s;
      out.push([0, 1].map((axis) => u * u * u * a[axis] + 3 * u * u * s * b[axis] + 3 * u * s * s * c[axis] + s * s * s * d[axis]) as Point);
    }
  }
  return out;
}
/** One hook of the edge: along it from 0 to 1, and out of it. It arches out, curls over to a tip, and a round bite leads back. */
const HOOK = bend([[0, 0], [-0.06, 0.42], [0.02, 0.86], [0.36, 1], [0.62, 1.1], [0.86, 0.98], [0.9, 0.7], [0.82, 0.78], [0.66, 0.8], [0.56, 0.62], [0.46, 0.42], [0.62, 0.1], [1, 0]], 8);
const KOOH = HOOK.map(([u, v]): Point => [1 - u, v]).reverse();
/** The stroke inside the foam, and the shadow it throws. */
const MARK = bend([[-0.55, -0.1], [-0.5, 0.42], [0.12, 0.6], [0.4, 0.2], [0.5, 0.02], [0.46, -0.2], [0.3, -0.34]], 6);
const CRESCENT: Point[] = [...MARK.slice(0, 10), ...bend([[0.34, 0.1], [0.12, 0.26], [-0.3, 0.12], [-0.55, -0.1]], 5)];

interface Edge {
  at: Point;
  /** Size of the hooks here. Where it is nearly nothing, the edge is smooth. */
  hooks: number;
  /** Curl against the way the edge is listed. */
  turned?: boolean;
}

/** @param edge all the way round, clockwise */
function foamOf(pen: Pen, edge: Edge[], ink: number, seed: number) {
  const far = [0];
  for (let i = 1; i < edge.length; i++) far.push(far[i - 1] + Math.hypot(edge[i].at[0] - edge[i - 1].at[0], edge[i].at[1] - edge[i - 1].at[1]));
  const all = far[far.length - 1];
  let from = 1;
  const find = (d: number): Edge => {
    while (from < edge.length - 1 && far[from] < d) from++;
    while (from > 1 && far[from - 1] > d) from--;
    const [a, b] = [edge[from - 1], edge[from]];
    const s = clamp((d - far[from - 1]) / (far[from] - far[from - 1] || 1));
    return { at: [mix(a.at[0], b.at[0], s), mix(a.at[1], b.at[1], s)], hooks: mix(a.hooks, b.hooks, s), turned: a.turned };
  };
  const outline: Point[] = [];
  // Hooks are counted, so that each keeps its size from one picture to the next.
  for (let d = 0, n = 0; d < all; ) {
    const a = find(d);
    if (a.hooks < ink * 6) {
      outline.push(a.at);
      d += Math.max(3, all / 160);
      continue;
    }
    const size = a.hooks * (0.62 + chance(seed + n * 1.7) ** 1.4 * 0.95);
    const b = find(Math.min(all, d + size));
    const [dx, dy] = [b.at[0] - a.at[0], b.at[1] - a.at[1]];
    const step = Math.hypot(dx, dy) || 1;
    // Round a corner the ends are close together, and the hook is small to match.
    const out = Math.min(size, step * 1.1) * (0.85 + chance(seed + n * 3) * 0.35);
    for (const [u, v] of a.turned ? KOOH : HOOK) outline.push([a.at[0] + dx * u + (dy / step) * v * out, a.at[1] + dy * u - (dx / step) * v * out]);
    d += size;
    n++;
  }
  trace(pen, outline);
  pen.strokeStyle = INK;
  pen.lineWidth = ink * 2.4;
  pen.stroke();
  pen.fillStyle = FOAM;
  pen.fill();
}

function mark(pen: Pen, [x, y]: Point, angle: number, size: number, ink: number) {
  const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size];
  const place = ([u, v]: Point): Point => [x + u * c + v * s, y + u * s - v * c];
  shape(pen, CRESCENT.map(place), SHADE);
  line(pen, MARK.map(place), INK, ink * 1.2);
}

// ---- a breaker

/** Its outline as control points, with 1 as its height: a swell when it begins, and a curl when it breaks. */
const SWELL = {
  back: [[-2.2, 0], [-1.2, 0], [-0.7, 0.98], [0, 1], [0.1, 1], [0.2, 0.98], [0.28, 0.93]],
  face: [[2, 0], [1.3, 0], [0.75, 0.35], [0.5, 0.62], [0.42, 0.74], [0.34, 0.86], [0.28, 0.93]],
} satisfies Record<string, Point[]>;
const CURL = {
  back: [[-2.4, 0], [-1.3, 0], [-0.95, 1.04], [-0.1, 1.02], [0.34, 1], [0.7, 0.8], [0.72, 0.46]],
  face: [[2, 0], [1.1, -0.02], [0.12, 0], [-0.12, 0.38], [-0.28, 0.68], [0.46, 0.98], [0.72, 0.46]],
} satisfies Record<string, Point[]>;

/** Where a point of the outline is: 0 at the foot of the wave, 1 at the tip of its lip. */
function along(side: "back" | "face", curl: number, at: number): Point {
  const start = at < 0.5 ? 0 : 3;
  const t = at < 0.5 ? at * 2 : at * 2 - 1;
  const u = 1 - t;
  const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  const p: Point = [0, 0];
  weights.forEach((w, i) => {
    for (const axis of [0, 1] as const) p[axis] += w * mix(SWELL[side][start + i][axis], CURL[side][start + i][axis], curl);
  });
  return p;
}

const STEPS = 44;

/** @param floor how far below its foot the water goes on */
function breaker(pen: Pen, x: number, y: number, tall: number, curl: number, time: number, floor: number, seed: number) {
  if (tall < 8) return;
  const at = ([px, py]: Point): Point => [x + px * tall, y - py * tall];
  const back = Array.from({ length: STEPS + 1 }, (_, i) => along("back", curl, i / STEPS));
  const face = Array.from({ length: STEPS + 1 }, (_, i) => along("face", curl, i / STEPS));
  /** The lines of the water all run from the foot to the lip, between the back and the hollow face. */
  const flow = (k: number, i: number): Point => at([mix(back[i][0], face[i][0], k), mix(back[i][1], face[i][1], k)]);
  const ink = Math.max(1, tall * 0.0055);

  // Short of the tip, which is all foam.
  const outline = [...back.slice(0, -2).map(at), ...face.slice(0, -2).map(at).reverse()];
  const foot = at(face[0]);
  const heel = at(back[0]);
  shape(pen, [...outline, [foot[0], foot[1] + floor], [heel[0], heel[1] + floor]], DEEP);

  const band = (k: number, half: number, from: number, to: number, color: string) => {
    const upper: Point[] = [];
    const lower: Point[] = [];
    const first = Math.round(from * STEPS);
    const last = Math.round(to * STEPS);
    for (let i = first; i <= last; i++) {
      const s = (i - first) / (last - first);
      const wide = half * Math.sin(Math.PI * Math.min(1, s * 0.94 + 0.06)) ** 0.7;
      upper.push(flow(clamp(k - wide), i));
      lower.unshift(flow(clamp(k + wide), i));
    }
    shape(pen, [...upper, ...lower], color);
  };
  // A few broad bands, as even as if they were cut with one sweep of the knife.
  const bands = 7;
  for (let n = 0; n < bands; n++) band(0.2 + (n / (bands - 1)) * 0.72, 0.026, 0, 0.93, BLUE);
  band(0.985, 0.012, 0.12, 0.8, PALE);
  line(pen, outline, INK, ink * 1.8);

  // Flecks of foam run up the face.
  pen.fillStyle = FOAM;
  for (let n = 0; n < 34; n++) {
    const t = 0.3 + ((chance(n * 3 + seed) + time * 0.018) % 1) * 0.42;
    const k = 0.26 + chance(n * 5 + seed) * 0.5;
    const [x0, y0] = flow(k, Math.round(t * STEPS));
    pen.beginPath();
    pen.arc(x0, y0, tall * (0.0035 + chance(n * 7) * 0.005), 0, Math.PI * 2);
    pen.fill();
  }

  // The foam: thin along the back, deeper towards the crest, and all of the lip.
  const reach = 0.3 + 0.7 * smooth(0.1, 0.85, curl);
  const start = 0.2;
  const full = mix(0.97, 0.8, smooth(0.15, 0.8, curl));
  const depth = (t: number) => 0.2 * smooth(start, 0.5, t) + 0.8 * smooth(full - 0.2, full, t) ** 1.6;
  const spot = (k: number, t: number): Point => {
    const [a, b] = [along("back", curl, t), along("face", curl, t)];
    return at([mix(a[0], b[0], k), mix(a[1], b[1], k)]);
  };
  const breath = 1 + 0.06 * Math.sin(time * 2.2 + seed);
  const size = (t: number, small: number, big: number) => tall * reach * breath * mix(small, big, smooth(0.5, 0.95, t));
  const edge: Edge[] = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = mix(start, 0.965, i / steps);
    edge.push({ at: spot(0, t), hooks: size(t, 0.085, 0.14) * smooth(0.46, 0.66, t) });
  }
  for (let i = 0; i <= 14; i++) {
    const t = mix(0.965, full, i / 14);
    edge.push({ at: spot(1, t), hooks: size(t, 0.06, 0.115), turned: true });
  }
  for (let i = 1; i <= steps; i++) {
    const t = mix(full, start, i / steps);
    edge.push({ at: spot(depth(t), t), hooks: size(t, 0.085, 0.1) * smooth(start + 0.04, start + 0.24, t), turned: true });
  }
  foamOf(pen, edge, ink, seed);

  // Marks in rows, with room between them.
  for (let row = 0; row < 3; row++)
    for (let n = 0; n < 9; n++) {
      const t = 0.52 + (n + (row % 2) * 0.5) * 0.054;
      if (t > 0.92) continue;
      const k = depth(t) * (0.24 + row * 0.27);
      const [p, q] = [spot(k, t - 0.01), spot(k, t + 0.01)];
      const room = Math.hypot(spot(0, t)[0] - spot(depth(t), t)[0], spot(0, t)[1] - spot(depth(t), t)[1]);
      const big = Math.min(size(t, 0.05, 0.08), room * 0.34) * (0.85 + chance(seed + row * 20 + n) * 0.3);
      if (big > ink * 4) mark(pen, spot(k, t), Math.atan2(q[1] - p[1], q[0] - p[0]), big, ink);
    }

  // Spray flies off the lip and falls like snow.
  const [tipX, tipY] = at(along("back", curl, 0.86));
  for (let n = 0; n < 20; n++) {
    const life = (time * (0.35 + chance(n) * 0.25) + chance(n * 3 + seed)) % 1;
    const push = reach * smooth(0.25, 0.7, curl) * tall;
    if (push < 4) break;
    if (life < 0.22) continue; // still part of the lip
    const dx = (chance(n * 5) * 1.15 - 0.3) * life * push;
    const dy = (-(0.25 + chance(n * 7) * 0.35) * life + 0.95 * life * life) * push;
    const r = tall * (0.005 + chance(n * 11) * 0.008) * (1 - life * 0.5);
    pen.beginPath();
    pen.arc(tipX + dx, tipY - tall * 0.06 + dy, r, 0, Math.PI * 2);
    pen.fillStyle = FOAM;
    pen.strokeStyle = INK;
    pen.lineWidth = ink * 1.2;
    pen.stroke();
    pen.fill();
  }
}

// ---- rolling swells

interface Swell {
  base: number;
  high: number;
  long: number;
  speed: number;
  phase: number;
  tints: [body: string, stripe: string, light: string];
  /** Size of the foam on its crests. */
  foam: number;
}

/** Height of the water: crests are narrower than troughs, as in the sea. */
function level({ base, high, long, speed, phase }: Swell, x: number, time: number) {
  const a = ((x - speed * time) / long) * Math.PI * 2 + phase;
  return base - high * (Math.exp(Math.sin(a) - 1) * 1.5 - 0.7) - high * 0.18 * Math.sin(a * 2.3 + time * 0.8);
}

function swell(pen: Pen, wave: Swell, width: number, bottom: number, time: number) {
  const { high, long, speed, phase, tints, foam } = wave;
  const step = Math.max(6, long / 60);
  const xs: number[] = [];
  for (let x = -step; x <= width + step; x += step) xs.push(x);
  const top = xs.map((x): Point => [x, level(wave, x, time)]);
  const ink = Math.max(1, high * 0.016);
  shape(pen, [...top, [width + step, bottom], [-step, bottom]], tints[0]);

  // Stripes keep the shape of the surface, flatter the deeper they are, and swell and thin out along the way.
  const floor = bottom - wave.base;
  for (let n = 0; n < 6; n++) {
    const deep = high * (0.3 + n * 0.46 + n * n * 0.03);
    if (deep > floor + high) break;
    const flat = 1 / (1 + n * 0.16);
    const stripe = (thick: number, shift: number, color: string) => {
      const upper: Point[] = [];
      const lower: Point[] = [];
      top.forEach(([x, y]) => {
        const a = ((x - speed * time) / long) * Math.PI * 2 + phase;
        const mid = wave.base + (y - wave.base) * flat + deep + shift;
        const half = thick * Math.max(0, 0.45 + 0.75 * Math.sin(a * 1.5 + n * 2.4));
        upper.push([x, mid - half]);
        lower.push([x, mid + half]);
      });
      shape(pen, [...upper, ...lower.reverse()], color);
    };
    stripe(high * 0.12, 0, tints[1]);
    if (n % 2 === 0) stripe(high * 0.028, high * 0.2, tints[2]);
  }
  line(pen, top, INK, ink * 1.6);

  if (!foam) return;
  // Crests stand where the sine is highest, and their foam travels along with them.
  const first = Math.floor((-long - speed * time) / long);
  for (let c = first; c < first + width / long + 3; c++) {
    const crest = speed * time + (c + (Math.PI / 2 - phase) / (Math.PI * 2)) * long;
    if (crest < -long || crest > width + long) continue;
    // A cap on the ridge: smooth behind, hooked in front and along its lower edge.
    const edge: Edge[] = [];
    const on = (s: number, deep: number): Point => {
      const x = crest + (s - 0.62) * long * 0.4;
      return [x, level(wave, x, time) + deep * foam * 1.7 * smooth(0, 0.75, s) * (1 - 0.75 * smooth(0.84, 1, s))];
    };
    for (let i = 0; i <= 24; i++) edge.push({ at: on(i / 24, 0), hooks: foam * 0.95 * smooth(0.5, 0.75, i / 24) });
    for (let i = 24; i >= 0; i--) edge.push({ at: on(i / 24, 1), hooks: foam * 0.95 * smooth(0.22, 0.55, i / 24), turned: true });
    foamOf(pen, edge, ink, c * 17);
    for (let n = 0; n < 5; n++) {
      const s = 0.44 + n * 0.1;
      const deep = n % 2 ? 0.34 : 0.62;
      const [p, q] = [on(s - 0.01, deep), on(s + 0.01, deep)];
      mark(pen, on(s, deep), Math.atan2(q[1] - p[1], q[0] - p[0]), foam * 0.55, ink);
    }
  }
}

// ---- the mountain and the boats

function mountain(pen: Pen, x: number, y: number, tall: number) {
  const side = (s: number): Point[] => Array.from({ length: 15 }, (_, i) => {
    const k = i / 14;
    return [x + s * tall * (0.075 + 1.8 * k ** 1.5), y - tall * (1 - k)];
  });
  const right = side(1);
  const left = side(-1);
  const whole = [...left.slice().reverse(), ...right];
  shape(pen, whole, "#51718a");
  const snow: Point[] = [...left.slice(0, 7).reverse(), ...right.slice(0, 7)];
  const low = y - tall * (1 - 6 / 14);
  const reach = right[6][0] - x;
  const notches = 14;
  for (let i = 1; i < notches; i++) {
    const away = 1 - (i / notches) * 2;
    snow.push([x + reach * away * 0.95, low + tall * (i % 2 ? 0.05 + chance(i + 3) * 0.16 * (1.2 - Math.abs(away)) : -0.05 - chance(i) * 0.08)]);
  }
  shape(pen, snow, FOAM);
  line(pen, whole, INK, Math.max(1, tall * 0.014));
}

/** A fast fish boat, its rowers bent low over the oars. */
function boat(pen: Pen, x: number, y: number, angle: number, long: number) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(angle);
  pen.scale(long, long);
  const ink = 0.007;
  pen.lineJoin = "round";
  for (let n = 0; n < 6; n++) {
    const rower = -0.27 + n * 0.095;
    pen.beginPath();
    pen.ellipse(rower, -0.052, 0.05, 0.04, 0.35, 0, Math.PI * 2);
    pen.fillStyle = "#1d4468";
    pen.strokeStyle = INK;
    pen.lineWidth = ink;
    pen.fill();
    pen.stroke();
    pen.beginPath();
    pen.arc(rower + 0.036, -0.094, 0.021, 0, Math.PI * 2);
    pen.fillStyle = "#efd3ae";
    pen.fill();
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(-0.5, -0.1);
  pen.quadraticCurveTo(-0.3, 0, 0.1, -0.015);
  pen.quadraticCurveTo(0.42, -0.04, 0.66, -0.23);
  pen.quadraticCurveTo(0.5, 0.05, 0.2, 0.085);
  pen.quadraticCurveTo(-0.25, 0.11, -0.5, -0.1);
  pen.closePath();
  pen.fillStyle = "#e2b98a";
  pen.fill();
  pen.lineWidth = ink * 1.4;
  pen.stroke();
  pen.beginPath();
  pen.moveTo(-0.42, -0.03);
  pen.quadraticCurveTo(0.2, 0.07, 0.56, -0.12);
  pen.strokeStyle = "#8a5730";
  pen.lineWidth = 0.014;
  pen.stroke();
  pen.restore();
}

// ---- all of it

const BACK: Swell["tints"] = ["#7fa9b8", "#4d86a3", "#d5e2dc"];
const MIDDLE: Swell["tints"] = [BLUE, DEEP, PALE];
const FRONT: Swell["tints"] = ["#17476f", "#0d2c4b", "#8fb9c6"];

/** @param size the height of the biggest breaker, at most */
export function drawSea(pen: Pen, width: number, height: number, time: number, size: number) {
  pen.clearRect(0, 0, width, height);
  pen.lineJoin = "round";
  pen.lineCap = "round";
  // It comes up, stays, and goes down again; the parts nearest to you arrive first and leave last.
  const tide = (early: number) => smooth(0.2 - early, 4.2 - early, time) * (1 - smooth(SEA_SECONDS - 3.4 + early, SEA_SECONDS - 0.4 + early * 0.4, time));
  const sunk = (early: number) => (1 - tide(early)) * size * 1.25;
  const long = size * 2.1;

  const far: Swell = { base: height - size * 0.42 + sunk(0), high: size * 0.1, long: long * 0.62, speed: size * 0.07, phase: 1, tints: BACK, foam: 0 };
  mountain(pen, width * (width < 700 ? 0.74 : 0.7), far.base + size * 0.12, size * 0.42);
  swell(pen, far, width, height, time);

  // A small breaker far off, and then the great one, which crosses the page while it curls over and falls.
  const roll = (from: number, to: number, tall: number, first: number, last: number, base: number, seed: number) => {
    const k = (time - from) / (to - from);
    if (k <= 0 || k >= 1) return;
    const up = smooth(0, 0.3, k) * (1 - smooth(0.8, 1, k) * 0.9);
    const curl = smooth(0.12, 0.6, k) * (1 + 0.03 * Math.sin(time * 2)) + smooth(0.78, 1, k) * 0.12;
    breaker(pen, mix(first, last, k), base + sunk(0.2), tall * up, curl, time, size, seed);
  };
  const reach = Math.max(width, size * 1.6);
  roll(1.2, 13, size * 0.5, reach * 0.42, reach * 1.12, height - size * 0.28, 3);

  const middle: Swell = { base: height - size * 0.26 + sunk(0.4), high: size * 0.12, long, speed: size * 0.13, phase: 2.4, tints: MIDDLE, foam: size * 0.055 };
  const afloat = (share: number, scale: number) => {
    const x = width * share + size * 0.05 * time;
    const y = level(middle, x, time);
    boat(pen, x, y + size * 0.015, Math.atan2(level(middle, x + 20, time) - level(middle, x - 20, time), 40) * 0.8, size * scale);
  };
  roll(3.2, 18.6, size, -size * 0.7, reach * 0.8, height - size * 0.14, 8);
  afloat(width < 700 ? 0.62 : 0.66, 0.44);
  if (width > 900) afloat(0.2, 0.36);
  swell(pen, middle, width, height, time);

  const front: Swell = { base: height - size * 0.1 + sunk(0.8), high: size * 0.13, long: long * 0.8, speed: size * 0.22, phase: 0.4, tints: FRONT, foam: size * 0.085 };
  swell(pen, front, width, height, time);
}
