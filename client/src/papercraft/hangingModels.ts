import { ball, box, cut, lathe, lift, move, ring, rod, sheet, turn, type Shape } from "./craft.ts";

/** What hangs from the ceiling of a drawing office: models somebody made at home out of balsa, card and paper. Their strings are tied at 0, 1, 0. */

const [BALSA, DARK, CARD, WHITE, RED, BLUE, YELLOW] = ["#f0d4a2", "#b98a4e", "#d6b07a", "#f8fbff", "#e2553f", "#2f7fe6", "#ffd35c"];

function biplane(): Shape {
  return [
    ...turn(lathe([[0, -0.92], [0.1, -0.9], [0.2, 0.1], [0.23, 0.6], [0.16, 0.72], [0, 0.74]], [CARD, CARD, CARD, RED, RED], 8), "x", 90),
    ...move(box(2.1, 0.06, 0.46, BALSA, DARK), 0, 0.4, 0.2), ...move(box(2.1, 0.06, 0.46, BALSA, DARK), 0, -0.14, 0.2),
    ...[-0.8, -0.35, 0.35, 0.8].flatMap((x) => [0.06, 0.36].flatMap((z) => move(box(0.04, 0.5, 0.04, DARK), x, 0.13, z))),
    ...move(box(0.8, 0.05, 0.26, BALSA, DARK), 0, 0.04, -0.86),
    ...move(turn(cut([[0, 0], [0.3, 0], [0.24, 0.36], [0.08, 0.36]], 0.05, RED), "y", 90), 0, 0.04, -0.74),
    ...move(box(0.1, 0.9, 0.05, DARK), 0, 0, 0.8),
    ...[-0.28, 0.28].flatMap((x) => move(turn(rod(0.14, 0.06, "#4a3a2a", 9), "z", 90), x, -0.46, 0.34)),
    ...move(rod(0.02, 0.6, DARK), 0, 0.72, 0.1),
  ];
}

function rocket(): Shape {
  return [
    ...lathe([[0, -0.78], [0.22, -0.78], [0.32, -0.3], [0.32, 0.1], [0.32, 0.3], [0.2, 0.72], [0, 1]], [CARD, WHITE, WHITE, BLUE, RED, RED], 10),
    ...[0, 120, 240].flatMap((degrees) => turn(cut([[0.2, -0.75], [0.62, -0.95], [0.62, -0.6], [0.26, -0.2]], 0.06, RED), "y", degrees)),
    ...lathe([[0, -0.96], [0.2, -0.96], [0.14, -0.78]], "#7a6a58", 8),
    ...lift(move(turn(rod(0.13, 0.06, YELLOW, 10), "x", 90), 0, -0.06, 0.32), 0.1),
  ];
}

function ship(): Shape {
  const sail = (x: number, low: number, high: number, half: number) =>
    sheet([[x, low, half], [x + 0.16, (low + high) / 2, half * 0.95], [x, high, half * 0.7], [x, high, -half * 0.7], [x + 0.16, (low + high) / 2, -half * 0.95], [x, low, -half]], WHITE);
  return [
    ...cut([[-0.7, -0.9], [0.62, -0.9], [1, -0.46], [0.5, -0.52], [-0.5, -0.52], [-0.95, -0.36]], 0.42, CARD, DARK),
    ...move(box(0.05, 1.5, 0.05, DARK), -0.28, 0.25), ...move(box(0.05, 1.3, 0.05, DARK), 0.4, 0.1),
    ...sail(-0.24, -0.34, 0.24, 0.44), ...sail(-0.24, 0.3, 0.8, 0.36), ...sail(0.44, -0.36, 0.16, 0.38), ...sail(0.44, 0.22, 0.62, 0.3),
    ...sheet([[-0.28, 0.98, 0], [-0.66, 0.9, 0], [-0.28, 0.82, 0]], RED),
  ];
}

function house(): Shape {
  const pane = (x: number, y: number, w: number, h: number, colour: string) => lift(move(box(w, h, 0.03, colour), x, y, 0.61), 0.1);
  return [
    ...cut([[-0.6, -0.8], [0.6, -0.8], [0.6, 0.1], [0, 0.62], [-0.6, 0.1]], 1.2, BALSA, CARD),
    ...[-1, 1].flatMap((side) => lift(move(turn(box(0.98, 0.07, 1.5, RED, DARK), "z", side * -41), side * 0.36, 0.36), 0.3)),
    ...pane(0, -0.5, 0.28, 0.58, BLUE), ...pane(-0.4, -0.3, 0.2, 0.24, WHITE), ...pane(0.4, -0.3, 0.2, 0.24, WHITE), ...pane(0, 0.16, 0.22, 0.22, YELLOW),
    ...lift(move(box(1.7, 0.08, 1.6, CARD, DARK), 0, -0.84), -0.5),
    ...lift(move(rod(0.015, 0.4, DARK), 0, 0.82), 0.5),
  ];
}

function balloon(): Shape {
  const sides = 12;
  const skin = lathe([[0.14, -0.4], [0.5, -0.06], [0.68, 0.32], [0.62, 0.62], [0.36, 0.9], [0, 1]], WHITE, sides);
  return [
    ...skin.map((face, i) => ({ ...face, colour: i % 2 ? WHITE : (i % sides) % 4 ? BLUE : RED })),
    ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => move(box(0.025, 0.42, 0.025, DARK), x * 0.15, -0.58, z * 0.15))),
    ...move(box(0.36, 0.28, 0.36, CARD, DARK), 0, -0.86),
  ];
}

/** Folded, not built: a paper crane. */
function crane(): Shape {
  return [
    ...[-1, 1].flatMap((side) => [
      ...sheet([[-0.3, -0.1, 0], [0.3, -0.1, 0], [0.1, 0.42, side]], side > 0 ? WHITE : "#d8ecff"),
      ...sheet([[-0.4, -0.06, 0], [0.4, -0.06, 0], [0, -0.5, side * 0.2]], "#bfe0ff"),
      ...sheet([[0.3, -0.14, side * 0.06], [0.5, -0.3, 0], [0.98, 0.52, 0]], WHITE),
      ...sheet([[-0.3, -0.14, side * 0.06], [-0.5, -0.3, 0], [-1.05, 0.5, 0]], WHITE),
    ]),
    ...sheet([[0.98, 0.52, 0], [0.86, 0.32, 0], [1.22, 0.26, 0]], RED),
    ...sheet([[-0.3, -0.06, 0], [0.3, -0.06, 0], [0, 0.26, 0]], WHITE),
    ...move(rod(0.012, 0.8, "#dcefff"), 0, 0.6),
  ];
}

/** A ringed planet, from a school project. */
function planet(): Shape {
  const band = ring(18, 1).flatMap(([x, z], i, all) => {
    const [u, w] = all[(i + 1) % all.length];
    return sheet([[x, 0, z], [u, 0, w], [u * 0.76, 0, w * 0.76], [x * 0.76, 0, z * 0.76]], i % 2 ? CARD : BALSA);
  });
  return [...turn([...ball(0.56, YELLOW, 12, 8), ...band], "z", 18), ...move(rod(0.012, 0.5, DARK), 0, 0.76)];
}

export const HANGING: (() => Shape)[] = [biplane, rocket, ship, house, balloon, crane, planet];
