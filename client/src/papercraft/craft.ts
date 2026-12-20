/**
 * A very small 3D drawing kit, for models that look cut out of card: flat faces, one light, and inked edges.
 * It draws on an ordinary canvas, so showing a model does not mean downloading three.js.
 */

export type Point = readonly [x: number, y: number, z: number];

export interface Face {
  /** Counterclockwise, seen from outside. x goes right, y up and z towards the viewer. */
  points: Point[];
  colour: string;
  /** A single sheet, seen from both sides. */
  isSheet?: boolean;
  /** Moves it forward in the drawing order, for details that lie flat on something else. */
  lift?: number;
}
export type Shape = Face[];

// ------------------------------------------------------------ making shapes

/** An outline, counterclockwise, cut out of something `thick`. */
export function cut(outline: [number, number][], thick: number, colour: string, edge = colour): Shape {
  const z = thick / 2;
  return [
    { points: outline.map(([x, y]) => [x, y, z] as const), colour },
    { points: outline.map(([x, y]) => [x, y, -z] as const).reverse(), colour },
    ...outline.map(([x, y], i): Face => {
      const [u, v] = outline[(i + 1) % outline.length];
      return { points: [[x, y, -z], [u, v, -z], [u, v, z], [x, y, z]], colour: edge };
    }),
  ];
}

export const box = (width: number, height: number, depth: number, colour: string, edge = colour) =>
  cut([[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]], depth, colour, edge);

/** Turned on a lathe: [radius, height] pairs from the bottom up, and one colour for each band between them. */
export function lathe(profile: [number, number][], colours: string | string[], sides = 10): Shape {
  const shape: Shape = [];
  for (let band = 0; band + 1 < profile.length; band++) {
    const [[r, low], [s, high]] = [profile[band], profile[band + 1]];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const at = (radius: number, y: number, angle: number): Point => [radius * Math.cos(angle), y, radius * Math.sin(angle)];
      const points = [at(r, low, a), ...(s ? [at(s, high, a), at(s, high, b)] : [at(0, high, 0)]), ...(r ? [at(r, low, b)] : [])];
      shape.push({ points, colour: typeof colours === "string" ? colours : colours[band % colours.length] });
    }
  }
  return shape;
}

export const ball = (radius: number, colour: string, sides = 10, rings = 6) =>
  lathe(Array.from({ length: rings + 1 }, (_, i) => [i % rings ? radius * Math.sin((i / rings) * Math.PI) : 0, -radius * Math.cos((i / rings) * Math.PI)]), colour, sides);

export const rod = (radius: number, length: number, colour: string, sides = 6) =>
  lathe([[0, -length / 2], [radius, -length / 2], [radius, length / 2], [0, length / 2]], colour, sides);

export const sheet = (points: Point[], colour: string): Shape => [{ points, colour, isSheet: true }];

export const ring = (count: number, radius: number): [number, number][] =>
  Array.from({ length: count }, (_, i) => [radius * Math.cos((i / count) * Math.PI * 2), radius * Math.sin((i / count) * Math.PI * 2)]);

// ------------------------------------------------------------ placing them

const change = (shape: Shape, how: (point: Point) => Point): Shape => shape.map((face) => ({ ...face, points: face.points.map(how) }));

export const move = (shape: Shape, dx: number, dy: number, dz = 0) => change(shape, ([x, y, z]) => [x + dx, y + dy, z + dz]);
export const stretch = (shape: Shape, sx: number, sy: number, sz: number) => change(shape, ([x, y, z]) => [x * sx, y * sy, z * sz]);
export const lift = (shape: Shape, by: number): Shape => shape.map((face) => ({ ...face, lift: by }));

const spin = (a: number, b: number, angle: number) => [a * Math.cos(angle) - b * Math.sin(angle), a * Math.sin(angle) + b * Math.cos(angle)];

/** Turned about one axis, in degrees. */
export function turn(shape: Shape, axis: "x" | "y" | "z", degrees: number): Shape {
  const angle = (degrees * Math.PI) / 180;
  return change(shape, ([x, y, z]) => {
    if (axis === "x") [y, z] = spin(y, z, angle);
    else if (axis === "y") [z, x] = spin(z, x, angle);
    else [x, y] = spin(x, y, angle);
    return [x, y, z];
  });
}

// ------------------------------------------------------------ drawing them

/** How far away the viewer stands. Models are about 2 across. */
const AWAY = 7;
const LIGHT: Point = [-0.46, 0.66, 0.6];

function shade(colour: string, light: number) {
  const value = Number.parseInt(colour.slice(1), 16);
  const part = (shift: number) => Math.min(255, Math.round(((value >> shift) & 255) * light));
  return `rgb(${part(16)},${part(8)},${part(0)})`;
}

export interface View {
  /** Degrees the model is turned to the side, and tipped towards the viewer. */
  turned: number;
  tipped: number;
  /** The size of 1 in the drawing, and where the model's middle goes. */
  unit: number;
  x: number;
  y: number;
}

/** The faces that show, as flat outlines from the back to the front. */
export function project(shape: Shape, { turned, tipped, unit, x, y }: View) {
  return turn(turn(shape, "y", turned), "x", tipped)
    .map((face) => {
      let [nx, ny, nz] = [0, 0, 0];
      const middle = [0, 0, 0];
      face.points.forEach(([ax, ay, az], i) => {
        const [bx, by, bz] = face.points[(i + 1) % face.points.length];
        nx += (ay - by) * (az + bz);
        ny += (az - bz) * (ax + bx);
        nz += (ax - bx) * (ay + by);
        [ax, ay, az].forEach((value, axis) => (middle[axis] += value / face.points.length));
      });
      const long = Math.hypot(nx, ny, nz) || 1;
      const facing = nz * (AWAY - middle[2]) - nx * middle[0] - ny * middle[1];
      const lit = ((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / long) * (facing < 0 ? -1 : 1);
      return {
        isSeen: face.isSheet || facing > 0,
        depth: middle[2] + (face.lift ?? 0),
        colour: shade(face.colour, 0.72 + 0.34 * Math.max(0, lit)),
        points: face.points.map(([px, py, pz]): [number, number] => {
          const near = (unit * AWAY) / (AWAY - pz);
          return [x + px * near, y - py * near];
        }),
      };
    })
    .filter((face) => face.isSeen)
    .sort((a, b) => a.depth - b.depth);
}

export function draw(pen: CanvasRenderingContext2D, shape: Shape, view: View, ink: string, thickness: number) {
  pen.lineJoin = "round";
  pen.lineWidth = thickness;
  pen.strokeStyle = ink;
  for (const { points, colour } of project(shape, view)) {
    pen.beginPath();
    for (const [x, y] of points) pen.lineTo(x, y);
    pen.closePath();
    pen.fillStyle = colour;
    pen.fill();
    pen.stroke();
  }
}

/** Sizes a canvas for this screen and wipes it. */
export function prepare(canvas: HTMLCanvasElement, width: number, height: number) {
  const dots = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [Math.round(width * dots), Math.round(height * dots)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const pen = canvas.getContext("2d")!;
  pen.setTransform(dots, 0, 0, dots, 0, 0);
  pen.clearRect(0, 0, width, height);
  return pen;
}
