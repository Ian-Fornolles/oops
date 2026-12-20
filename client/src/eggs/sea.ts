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

/** One claw: it leaves at an angle, and bends further and further until it ends in a point. */
function claw(x: number, y: number, angle: number, long: number, wide: number, bend: number): Point[] {
  const left: Point[] = [];
  const right: Point[] = [];
  const steps = 9;
  for (let i = 0; i <= steps; i++) {
    const s = i / steps;
    const turn = angle + bend * s * s;
    const half = (wide / 2) * (1 - s) ** 0.75 * (1 + 0.35 * Math.sin(s * Math.PI * 2.2));
    left.push([x + Math.sin(turn) * half, y - Math.cos(turn) * half]);
    right.unshift([x - Math.sin(turn) * half, y + Math.cos(turn) * half]);
    x += (Math.cos(turn) * long) / steps;
    y += (Math.sin(turn) * long) / steps;
  }
  return [...left, ...right];
}
const blob = (x: number, y: number, r: number): Point[] => Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 14) * Math.PI * 2) * r, y + Math.sin((i / 14) * Math.PI * 2) * r]);

/** A hand of foam: a knuckled palm with claws reaching the way it points. Its outline goes round the whole of it. */
function hand(pen: Pen, x: number, y: number, angle: number, size: number, bend: number, seed: number, time: number, ink: number) {
  const parts: Point[][] = [];
  const creases: Point[][] = [];
  // Knuckles all round, so that hands next to each other make one lumpy edge.
  parts.push(blob(x, y, size * 0.4));
  for (let i = 0; i < 6; i++) {
    const a = angle + (i / 5 - 0.5) * 3.6;
    parts.push(blob(x + Math.cos(a) * size * 0.34, y + Math.sin(a) * size * 0.34, size * (0.15 + chance(seed + i) * 0.09)));
  }
  const fingers = 5;
  for (let i = 0; i < fingers; i++) {
    const side = i / (fingers - 1) - 0.5;
    const a = angle + side * 2.1 + Math.sin(time * 2.1 + seed + i * 1.3) * 0.09;
    const long = size * (0.8 + chance(seed * 3 + i) * 0.7) * (1 - Math.abs(side) * 0.5);
    const fx = x + Math.cos(a) * size * 0.36;
    const fy = y + Math.sin(a) * size * 0.36;
    const hook = bend * (1 + chance(seed * 5 + i) * 0.7) + Math.sin(time * 1.7 + i + seed) * 0.15;
    parts.push(claw(fx, fy, a, long, size * 0.25, hook));
    // Every claw has a smaller one growing from its back.
    parts.push(claw(fx + Math.cos(a) * long * 0.3, fy + Math.sin(a) * long * 0.3, a - Math.sign(bend) * 0.9, long * 0.5, size * 0.15, hook * 1.3));
    if (i % 2 === 0) creases.push(claw(x, y, a - 0.3 * Math.sign(bend), long * 0.75, 0, hook * 0.7).slice(3, 9));
  }
  pen.strokeStyle = INK;
  pen.lineWidth = ink * 2;
  for (const part of parts) {
    trace(pen, part);
    pen.stroke();
  }
  for (const part of parts) shape(pen, part, FOAM);
  for (const crease of creases) line(pen, crease, SHADE, Math.max(ink * 0.8, size * 0.035));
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

  const outline = [...back.map(at), ...face.map(at).reverse()];
  const foot = at(face[0]);
  const heel = at(back[0]);
  shape(pen, [...outline, [foot[0], foot[1] + floor], [heel[0], heel[1] + floor]], BLUE);

  const band = (k: number, half: number, from: number, to: number, color: string) => {
    const upper: Point[] = [];
    const lower: Point[] = [];
    const first = Math.round(from * STEPS);
    const last = Math.round(to * STEPS);
    for (let i = first; i <= last; i++) {
      const s = (i - first) / (last - first);
      const wide = half * Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08)) ** 0.6;
      const drift = k + Math.sin(s * 5 + time * 1.5 + k * 9) * 0.006;
      upper.push(flow(clamp(drift - wide), i));
      lower.unshift(flow(clamp(drift + wide), i));
    }
    shape(pen, [...upper, ...lower], color);
  };
  const lines = 15;
  for (let n = 0; n < lines; n++) {
    const k = 0.07 + (n / (lines - 1)) * 0.91;
    band(k, 0.019, 0, 0.97 - chance(seed + n) * 0.06, DEEP);
    if (n % 2) band(k + 0.032, 0.0085, 0.04 + chance(seed + n * 2) * 0.1, 0.9 - chance(n) * 0.12, PALE);
  }
  line(pen, outline, INK, ink * 1.6);

  // The foam lies on its back like a lace collar: a smooth white band, and hands of foam along both of its edges.
  const start = 0.27;
  const depth = (t: number) => 0.14 * Math.sin(Math.PI * Math.min(1, ((t - start) / (1 - start)) * 0.72 + 0.02)) ** 0.7;
  const cap: Point[] = [];
  const edge: Point[] = [];
  for (let i = Math.round(start * STEPS); i <= STEPS; i++) {
    cap.push(flow(0, i));
    edge.unshift(flow(depth(i / STEPS), i));
  }
  shape(pen, [...cap, ...edge], FOAM);
  line(pen, cap, INK, ink * 1.6);

  const reach = 0.4 + 0.6 * smooth(0.1, 0.8, curl);
  /** Hands at even distances along a line of the water, from one point on it to another. */
  const fringe = (k: (t: number) => number, from: number, to: number, count: number, look: (s: number) => [size: number, lean: number, bend: number], row: number) => {
    const points = Array.from({ length: 61 }, (_, i): Point => {
      const t = mix(from, to, i / 60);
      const [a, b] = [along("back", curl, t), along("face", curl, t)];
      return at([mix(a[0], b[0], k(t)), mix(a[1], b[1], k(t))]);
    });
    const far = [0];
    for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    for (let n = 0, i = 1; n < count; n++) {
      const goal = (n / (count - 1)) * far[60];
      while (i < 60 && far[i] < goal) i++;
      const angle = Math.atan2(points[i][1] - points[i - 1][1], points[i][0] - points[i - 1][0]);
      const part = (goal - far[i - 1]) / (far[i] - far[i - 1] || 1);
      const [size, lean, bend] = look(n / (count - 1));
      const uneven = 0.8 + chance(seed + row + n * 3) * 0.45;
      hand(pen, mix(points[i - 1][0], points[i][0], part), mix(points[i - 1][1], points[i][1], part), angle + lean, size * uneven * tall * reach, bend, seed + row + n * 7.3, time, ink);
    }
  };
  // Down the water first, then inside the curl, then the crest, and the biggest hands last, at the lip.
  fringe(depth, start, 0.93, 21, (s) => [mix(0.036, 0.066, s), mix(1.5, 1, s), -0.9], 100);
  if (curl > 0.35) fringe(() => 1, 0.7, 0.97, 8, (s) => [mix(0.04, 0.09, s), 0.8, 1.1], 200);
  fringe(() => 0, start, 0.985, 25, (s) => [mix(0.04, 0.118, s ** 1.5), mix(-0.75, 0.05, s), mix(1.2, 1.5, s)], 300);

  // Spray flies off the lip and falls like snow.
  const [tipX, tipY] = at(along("back", curl, 0.86));
  for (let n = 0; n < 46; n++) {
    const life = (time * (0.35 + chance(n) * 0.25) + chance(n * 3 + seed)) % 1;
    const push = reach * smooth(0.25, 0.7, curl) * tall;
    if (push < 4) break;
    const dx = (chance(n * 5) * 1.15 - 0.3) * life * push;
    const dy = (-(0.25 + chance(n * 7) * 0.35) * life + 0.95 * life * life) * push;
    const r = tall * (0.005 + chance(n * 11) * 0.008) * (1 - life * 0.5);
    pen.beginPath();
    pen.arc(tipX + dx, tipY - tall * 0.06 + dy, r, 0, Math.PI * 2);
    pen.fillStyle = FOAM;
    pen.strokeStyle = INK;
    pen.lineWidth = ink * 1.3;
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
  for (let n = 0; n < 9; n++) {
    const deep = high * (0.16 + n * 0.3 + n * n * 0.018);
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
    stripe(high * 0.085, 0, tints[1]);
    if (n % 2 === 0) stripe(high * 0.03, high * 0.15, tints[2]);
  }
  line(pen, top, INK, ink * 1.6);

  if (!foam) return;
  // Crests stand where the sine is highest, and their foam travels along with them.
  const first = Math.floor((-long - speed * time) / long);
  for (let c = first; c < first + width / long + 3; c++) {
    const crest = speed * time + (c + (Math.PI / 2 - phase) / (Math.PI * 2)) * long;
    if (crest < -long || crest > width + long) continue;
    // A row along the ridge, and a smaller one sliding down its front.
    for (const [hands, drop, share] of [[8, 0.8, 0.75], [9, 0.1, 1.15]]) {
      for (let n = 0; n < hands; n++) {
        const x = crest + (n / (hands - 1) - 0.6) * long * 0.36 + drop * foam * 0.8;
        const slope = Math.atan2(level(wave, x + 4, time) - level(wave, x - 4, time), 8);
        const size = foam * share * (0.3 + 0.62 * Math.sin(((n + 0.6) / hands) * Math.PI)) * (0.85 + chance(c * 13 + n) * 0.4);
        hand(pen, x, level(wave, x, time) + foam * drop, slope + (drop > 0.5 ? 0.9 : -0.35), size, 1.3, c * 17 + n * 5 + drop, time, ink);
      }
    }
  }
}

// ---- the mountain and the boats

function mountain(pen: Pen, x: number, y: number, tall: number) {
  const side = (s: number): Point[] => Array.from({ length: 15 }, (_, i) => {
    const k = i / 14;
    return [x + s * tall * (0.13 + 1.75 * k ** 1.55), y - tall * (1 - k)];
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
