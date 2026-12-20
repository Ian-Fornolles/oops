import { CLEAR_SECONDS, COLUMNS, cellsOf, type Blocks } from "./rules.ts";

/** The game's screen: 160 by 144 dots in four shades, with the pile on the left and the numbers on the right. */

export const WIDTH = 160;
export const HEIGHT = 144;
/** Real pixels for each dot, so that a moving piece can stop between two dots. */
export const DETAIL = 4;
export const CELL = 8;
export const LEFT = 16;
const SHADES = ["#9bbc0f", "#8bac0f", "#306230", "#0f380f"];
export const FONT = '8px "Press Start 2P"';

/** One pattern of dots for each kind of piece, so they can be told apart without colours. */
const TILES = [
  ["33333333", "32222223", "32112223", "32122223", "32222123", "32221123", "32222223", "33333333"],
  ["33333333", "30000003", "30333303", "30333303", "30333303", "30333303", "30000003", "33333333"],
  ["33333333", "31111113", "31222213", "31200213", "31200213", "31222213", "31111113", "33333333"],
  ["33333333", "32222223", "32000023", "32022023", "32022023", "32000023", "32222223", "33333333"],
  ["33333333", "30000003", "30000003", "30033003", "30033003", "30000003", "30000003", "33333333"],
  ["33333333", "31111113", "31011113", "31111113", "31111113", "31111013", "31111113", "33333333"],
  ["33333333", "32222223", "32222223", "32233223", "32233223", "32222223", "32222223", "33333333"],
];
const WALL = ["22222223", "21111123", "22222223", "33333333", "22232222", "11232111", "22232222", "33333333"];

function tile(rows: string[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL;
  const pen = canvas.getContext("2d")!;
  rows.forEach((row, y) =>
    [...row].forEach((shade, x) => {
      pen.fillStyle = SHADES[Number(shade)];
      pen.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}

export interface View {
  game: Blocks;
  /** Where the moving piece is drawn, in cells. It glides between the places the rules allow. */
  at: { x: number; y: number };
  state: "title" | "playing" | "paused" | "over";
  best: number;
  isTouch: boolean;
  seconds: number;
}

export function createPainter(canvas: HTMLCanvasElement) {
  canvas.width = WIDTH * DETAIL;
  canvas.height = HEIGHT * DETAIL;
  const pen = canvas.getContext("2d")!;
  const tiles = TILES.map(tile);
  const wall = tile(WALL);
  const snap = (n: number) => Math.round(n * DETAIL) / DETAIL;
  const box = (x: number, y: number, width: number, height: number, shade: number) => {
    pen.fillStyle = SHADES[shade];
    pen.fillRect(x, y, width, height);
  };
  const write = (text: string, x: number, y: number, shade = 3, align: CanvasTextAlign = "left") => {
    pen.fillStyle = SHADES[shade];
    pen.textAlign = align;
    pen.fillText(text, x, y);
  };
  const panel = (y: number, height: number) => {
    box(106, y, 52, height, 3);
    box(107, y + 1, 50, height - 2, 0);
    box(108, y + 2, 48, 1, 1);
  };
  const notice = (lines: string[], blink?: string) => {
    const height = 14 + (lines.length + (blink ? 1 : 0)) * 12;
    const top = Math.round((HEIGHT - height) / 2);
    box(12, top, 88, height, 3);
    box(14, top + 2, 84, height - 4, 0);
    lines.forEach((line, i) => write(line, 56.5, top + 9 + i * 12, 3, "center"));
    if (blink) write(blink, 56.5, top + 9 + lines.length * 12, 2, "center");
  };

  return ({ game, at, state, best, isTouch, seconds }: View) => {
    pen.setTransform(DETAIL, 0, 0, DETAIL, 0, 0);
    pen.imageSmoothingEnabled = false;
    pen.font = FONT;
    pen.textBaseline = "top";
    box(0, 0, WIDTH, HEIGHT, 1);
    for (let y = 0; y < HEIGHT; y += CELL) for (const x of [LEFT - CELL, LEFT + COLUMNS * CELL]) pen.drawImage(wall, x, y);
    box(0, 0, LEFT - CELL, HEIGHT, 2);
    box(LEFT, 0, COLUMNS * CELL, HEIGHT, 0);

    const isHidden = state === "paused" || state === "title"; // no planning ahead while it waits
    if (!isHidden) {
      const { clearing, piece } = game;
      const isLit = clearing && Math.floor((clearing.left / CLEAR_SECONDS) * 6) % 2 === 0;
      game.board.forEach((row, y) =>
        row.forEach((kind, x) => {
          if (kind < 0) return;
          if (clearing?.rows.includes(y)) box(LEFT + x * CELL, y * CELL, CELL, CELL, isLit ? 3 : 1);
          else pen.drawImage(tiles[kind], LEFT + x * CELL, y * CELL);
        }),
      );
      if (!clearing && state === "playing") {
        const cells = cellsOf(piece.kind, piece.turns);
        const { floor } = game;
        for (const [cx, cy] of cells) {
          if (floor + cy < 0) continue;
          const [x, y] = [LEFT + (piece.x + cx) * CELL, (floor + cy) * CELL];
          box(x, y, CELL, CELL, 1);
          box(x + 1, y + 1, CELL - 2, CELL - 2, 0);
        }
        for (const [cx, cy] of cells) pen.drawImage(tiles[piece.kind], snap(LEFT + (at.x + cx) * CELL), snap((at.y + cy) * CELL));
      }
    }

    panel(3, 27);
    write("SCORE", 112, 8);
    write(String(Math.min(999_999, game.score)), 156, 19, 3, "right");
    panel(33, 27);
    write("LEVEL", 112, 38);
    write(String(game.level), 156, 49, 3, "right");
    panel(63, 27);
    write("LINES", 112, 68);
    write(String(game.lines), 156, 79, 3, "right");
    panel(94, 46);
    write("NEXT", 116, 99);
    if (!isHidden) {
      const cells = cellsOf(game.next, 0);
      const [xs, ys] = [cells.map(([x]) => x), cells.map(([, y]) => y)];
      const middle = (n: number[]) => (Math.min(...n) + Math.max(...n) + 1) / 2;
      for (const [x, y] of cells) pen.drawImage(tiles[game.next], Math.round(132 + (x - middle(xs)) * CELL), Math.round(123 + (y - middle(ys)) * CELL));
    }

    const isOn = seconds % 1 < 0.65;
    const go = isOn ? (isTouch ? "TAP HERE" : "> START <") : " ";
    if (state === "title") {
      notice(best ? ["OOPS!", "BLOCKS", "", "BEST", String(best)] : ["OOPS!", "BLOCKS", ""], go);
    } else if (state === "paused") notice(["PAUSED"], go);
    else if (state === "over") notice(["GAME OVER", game.score > 0 && game.score >= best ? "NEW BEST!" : `BEST ${best}`, String(game.score)], go);
  };
}
