import type { ThemeId } from "../themes.ts";
import { ball, box, cut, lathe, lift, move, ring, rod, stretch, turn, type Shape } from "./craft.ts";

/** One thing from each theme's world, for the admins' theme buttons. Each is about 2 across, around the middle. */

type Outline = [number, number][];
/** A flat detail on the front of something, just proud of `z`. */
const plate = (outline: Outline, z: number, colour: string, up = 0.5) => lift(move(cut(outline, 0.02, colour), 0, 0, z), up);
const rect = (x: number, y: number, width: number, height: number): Outline => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
const disc = (x: number, y: number, radius: number, sides = 10, tall = 1) => ring(sides, radius).map(([a, b]): [number, number] => [a + x, b * tall + y]);
const bothSides = (make: (side: number) => Shape) => [...make(-1), ...make(1)];

/** A beige desktop computer with a window open. */
function computer(): Shape {
  return [
    ...move(box(1.8, 1.4, 0.5, "#e9e4d4"), 0, 0.26, 0.1),
    ...move(box(1.2, 1, 0.5, "#cfc9b6"), 0, 0.26, -0.35),
    ...plate(rect(-0.74, -0.24, 1.48, 1.02), 0.36, "#6cb4f5"),
    ...plate(rect(-0.5, -0.1, 0.96, 0.7), 0.38, "#f4f8ff", 0.7),
    ...plate(rect(-0.5, 0.44, 0.96, 0.16), 0.39, "#1d52c4", 0.8),
    ...plate(rect(0.3, 0.47, 0.11, 0.1), 0.4, "#f0653a", 0.9),
    ...[0.26, 0.12, -0.02].flatMap((y, i) => plate(rect(-0.4, y, 0.7 - i * 0.16, 0.06), 0.39, "#8fa8cc", 0.8)),
    ...move(box(1.9, 0.34, 0.9, "#ddd7c4"), 0, -0.66),
    ...plate(rect(0.2, -0.7, 0.5, 0.07), 0.46, "#8a8472"), ...plate(rect(-0.74, -0.7, 0.12, 0.08), 0.46, "#6cc024"),
  ];
}

/** A cushion in the shape of a paw. */
function paw(): Shape {
  const pad = (x: number, y: number, wide: number, tall: number) => lift(move(stretch(ball(1, "#ff8fb4", 10, 6), wide, tall, 0.16), x, y, 0.36), 0.3);
  return [
    ...move(stretch(ball(0.9, "#fff8fa", 14, 8), 1, 0.92, 0.46), 0, -0.14),
    ...[[-0.7, 0.36], [-0.26, 0.7], [0.26, 0.7], [0.7, 0.36]].flatMap(([x, y]) => [...move(stretch(ball(0.34, "#fff8fa", 10, 6), 1, 1.1, 0.8), x, y), ...pad(x, y, 0.17, 0.21)]),
    ...pad(0, -0.2, 0.46, 0.36),
  ];
}

function skull(): Shape {
  return [
    ...move(stretch(ball(0.82, "#e6e2d8", 12, 8), 1, 0.92, 1.02), 0, 0.22),
    ...move(box(0.92, 0.5, 0.7, "#d8d2c4"), 0, -0.6, 0.24),
    ...bothSides((side) => plate(disc(side * 0.34, 0.1, 0.25, 9), 0.84, "#171412")),
    ...plate([[-0.1, -0.28], [0.1, -0.28], [0, -0.04]], 0.9, "#171412"),
    ...[-0.3, -0.1, 0.1, 0.3].flatMap((x) => plate(rect(x - 0.02, -0.8, 0.04, 0.36), 0.61, "#171412")),
  ];
}

function hat(): Shape {
  return [
    ...stretch(lathe([[0, -0.36], [0.72, -0.38], [1.2, -0.16], [1.16, -0.1], [0.66, -0.27]], "#9a5a2c", 14), 1, 1, 0.82),
    ...lift(stretch(lathe([[0.64, -0.32], [0.62, -0.1], [0.58, 0.36], [0.42, 0.56], [0.16, 0.42], [0, 0.38]], ["#4a2410", "#b5713a", "#b5713a", "#a5652f", "#8a5226"], 12), 1, 1, 0.78), 0.25),
    ...plate([[-0.1, -0.28], [0, -0.22], [0.1, -0.28], [0.07, -0.17], [0.14, -0.09], [0.04, -0.08], [0, 0.02], [-0.04, -0.08], [-0.14, -0.09], [-0.07, -0.17]], 0.54, "#ffd166"),
  ];
}

/** A striped sun behind a palm. */
function sunset(): Shape {
  const wide = (y: number) => Math.sqrt(Math.max(0, 0.98 - y * y));
  const slices = ["#ffe066", "#ffc163", "#ff9a6b", "#ff6f9c", "#ff4fb4"].flatMap((colour, i) => {
    const top = 0.98 - i * 0.36;
    const bottom = top - 0.34 + i * 0.045;
    const middle = (top + bottom) / 2;
    return move(cut([[-wide(bottom), bottom], [wide(bottom), bottom], [wide(middle), middle], [wide(top), top], [-wide(top), top], [-wide(middle), middle]], 0.16, colour), 0, 0, -0.3);
  });
  return [
    ...slices,
    ...[0, 1, 2, 3].flatMap((i) => move(turn(box(0.13, 0.36, 0.13, i % 2 ? "#7a3aa8" : "#9148c4"), "z", -6 - i * 3), 0.16 + i * i * 0.03, i * 0.31 - 0.76, 0.4)),
    ...move([0, 60, 120, 180, 240, 300].flatMap((degrees) => turn(cut([[0, -0.05], [0.3, 0.06], [0.66, -0.2], [0.34, 0.2], [0, 0.08]], 0.05, "#2bd4c0"), "y", degrees)), 0.46, 0.46, 0.4),
    ...move(box(1.5, 0.12, 0.9, "#3df2ff"), 0, -0.96, 0.1),
  ];
}

/** A block of running code. */
function code(): Shape {
  const roll = [3, 5, 2, 6, 4, 1, 5];
  return [
    ...box(1.5, 1.8, 0.7, "#0a2a14", "#0d3a1c"),
    ...roll.flatMap((start, column) => Array.from({ length: 7 }, (_, i) => i).filter((i) => (i + start) % 7 < 4).flatMap((i) => plate(rect(-0.66 + column * 0.19, -0.8 + i * 0.23, 0.13, 0.16), 0.36, ["#eafff0", "#3dff7c", "#17b04c", "#0f7a35"][(i + start) % 7]))),
    ...[-0.6, -0.2, 0.2, 0.6].flatMap((y) => move(box(0.04, 0.1, 0.5, "#3dff7c"), 0.76, y)),
    ...move(box(1.8, 0.08, 1, "#17b04c"), 0, -0.94),
  ];
}

function ice(): Shape {
  const crystal = (tall: number, radius: number, colour: string) => lathe([[0, 0], [radius, 0], [radius * 1.08, tall * 0.7], [0, tall]], [colour, colour, "#f4fcff"], 6);
  return move([
    ...crystal(1.95, 0.34, "#8fd6ec"),
    ...move(turn(crystal(1.35, 0.26, "#6dbad6"), "z", 24), -0.34, 0, 0.1),
    ...move(turn(crystal(1.2, 0.26, "#a9e2f2"), "z", -27), 0.36, 0, 0.14),
    ...move(turn(crystal(0.85, 0.2, "#c5eef8"), "x", 26), 0.04, 0, 0.36),
    ...lathe([[0, -0.14], [0.86, -0.14], [0.7, 0.06], [0, 0.1]], "#dff4fa", 8),
  ], 0, -0.86);
}

/** A little pocket console, wider than it is tall. */
function handheld(): Shape {
  const button = (x: number, y: number) => lift(move(turn(rod(0.12, 0.12, "#a3195b", 9), "x", 90), x, y, 0.22), 0.5);
  return [
    ...cut([[-1.1, -0.3], [-0.8, -0.6], [0.8, -0.6], [1.1, -0.3], [1.1, 0.4], [0.9, 0.6], [-0.9, 0.6], [-1.1, 0.4]], 0.34, "#8bac0f", "#5f7d12"),
    ...plate(rect(-0.5, -0.4, 1, 0.86), 0.18, "#0f380f"),
    ...plate(rect(-0.42, -0.32, 0.84, 0.7), 0.19, "#c4dc4a", 0.7),
    ...[[-0.3, -0.2, 0.14], [-0.1, -0.2, 0.28], [0.1, -0.2, 0.2], [0.24, -0.2, 0.42]].flatMap(([x, y, tall]) => plate(rect(x, y, 0.1, tall), 0.2, "#306230", 0.9)),
    ...lift(move(box(0.4, 0.13, 0.1, "#0f380f"), -0.78, 0.04, 0.21), 0.5),
    ...lift(move(box(0.13, 0.4, 0.1, "#0f380f"), -0.78, 0.04, 0.21), 0.55),
    ...button(0.68, -0.08), ...button(0.9, 0.14),
  ];
}

function gear(): Shape {
  const teeth = 10;
  const at = (radius: number, i: number): [number, number] => [radius * Math.cos((i / teeth) * Math.PI * 2), radius * Math.sin((i / teeth) * Math.PI * 2)];
  const outline = Array.from({ length: teeth }, (_, i) => [at(0.76, i), at(1, i + 0.1), at(1, i + 0.38), at(0.76, i + 0.48)]).flat();
  return [
    ...cut(outline, 0.3, "#d4af37", "#a67c1f"),
    ...bothSides((side) => [
      ...lift(move(cut(disc(0, 0, 0.58, 16), 0.02, "#8a5a26"), 0, 0, side * 0.16), 0.2),
      ...[0, 60, 120].flatMap((angle) => lift(move(turn(box(1.14, 0.13, 0.03, "#f0c878"), "z", angle), 0, 0, side * 0.18), 0.3)),
      ...lift(move(turn(rod(0.22, 0.16, "#b87333", 12), "x", 90), 0, 0, side * 0.22), 0.4),
    ]),
  ];
}

/** Hokusai's wave, with a boat under it. */
function wave(): Shape {
  const body: Outline = [[-1.05, -0.8], [1.05, -0.8], [0.98, -0.5], [0.55, -0.6], [0.16, -0.42], [-0.04, -0.06], [0.02, 0.28], [0.26, 0.42], [0.56, 0.3], [0.5, 0.66], [0.14, 0.92], [-0.3, 0.84], [-0.66, 0.44], [-0.88, -0.14]];
  const foam: Outline = [[0.02, 0.3], [0.1, 0.16], [0.24, 0.28], [0.34, 0.06], [0.46, 0.22], [0.6, 0.02], [0.68, 0.26], [0.82, 0.2], [0.72, 0.5], [0.5, 0.78], [0.14, 1], [-0.34, 0.9], [-0.7, 0.48], [-0.6, 0.46], [-0.28, 0.72], [0.1, 0.74], [0.3, 0.58]];
  const stripe = (shift: number): Outline => [[-0.62 + shift, -0.72], [-0.5 + shift, -0.72], [-0.36 + shift, 0.02], [-0.2 + shift, 0.42], [-0.34 + shift, 0.36], [-0.5 + shift, 0]];
  return [
    ...cut(body, 0.66, "#1b4b72", "#2f719c"),
    ...lift(cut(foam, 0.82, "#fbf4e4", "#dce9ea"), 0.15),
    ...plate(stripe(0), 0.35, "#8fb4c4", 0.2), ...plate(stripe(0.26).map(([x, y]) => [x, y * 0.9 - 0.06]), 0.35, "#8fb4c4", 0.2),
    ...lift(move(cut([[-0.36, 0], [0.3, 0], [0.5, 0.2], [0.3, 0.12], [-0.34, 0.12], [-0.5, 0.2]], 0.2, "#e0b98a", "#a8834f"), 0.56, -0.6, 0.46), 0.8),
    ...move(box(2.2, 0.12, 0.9, "#0b2d48"), 0, -0.86),
  ];
}

/** A pair of compasses on a drawing, with a set square behind it. */
function compasses(): Shape {
  return [
    ...move(box(1.9, 0.06, 1.3, "#0d6efd"), 0, -0.88),
    ...[-0.6, -0.2, 0.2, 0.6].flatMap((x) => lift(move(box(0.03, 0.02, 1.28, "#a8e6ff"), x, -0.84), 0.2)),
    ...bothSides((side) => [
      ...move(turn(box(0.15, 1.2, 0.15, "#dfe8f2"), "z", side * 17), side * 0.21, 0.14),
      ...move(turn(lathe([[0, -0.2], [0.06, 0.2], [0, 0.2]], side < 0 ? "#5a6b80" : "#ffe27a", 6), "z", side * 17), side * 0.44, -0.62),
    ]),
    ...lift(move(turn(rod(0.17, 0.26, "#8fa6c0", 10), "x", 90), 0, 0.76, 0.02), 0.4),
    ...move(rod(0.06, 0.28, "#5a6b80"), 0, 1),
    ...lift(move(box(0.5, 0.06, 0.06, "#8fa6c0"), 0, 0.12, 0.08), 0.3),
    ...move(turn(cut([[-0.4, 0], [0.4, 0], [-0.4, 0.62]], 0.05, "#ffe27a"), "x", -14), 0.5, -0.83, -0.42),
  ];
}

export const THEME_MODELS: Record<ThemeId, () => Shape> = {
  xp: computer, kitty: paw, goth: skull, country: hat, vaporwave: sunset, matrix: code, glacial: ice, gameboy: handheld, steampunk: gear, ukiyoe: wave, blueprint: compasses,
};
