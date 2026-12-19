import rainUrl from "./assets/matrix-rain.woff2";
import { currentTheme, isHiddenTheme, onThemeChange } from "./themes.ts";

/** Matrix's background: katakana, letters and digits falling down the page, in the same font as the rest of that theme. */

const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン" + "0123456789ABCDEFXZ{}<>=+*;:";
const KANA = 46;
const FONT = '"Matrix Rain", "M PLUS 1 Code", monospace';
const TICK_MS = 55;
/** Near columns are big and bright, far ones small and dim. */
const DEPTHS = [
  { size: 12, colour: "#0f7a35", head: "#7fe09b" },
  { size: 16, colour: "#17b04c", head: "#d2ffdd" },
  { size: 21, colour: "#2bea6b", head: "#f4fff6" },
];

interface Column {
  x: number;
  depth: (typeof DEPTHS)[number];
  /** The row of the leading glyph. Negative while it waits above the page. */
  row: number;
  /** Moves once every this many ticks. */
  every: number;
  last: string;
}

const pick = <T,>(from: ArrayLike<T>) => from[Math.floor(Math.random() * from.length)];

export function startRain() {
  const canvas = document.createElement("canvas");
  canvas.className = "background rain";
  canvas.setAttribute("aria-hidden", "true");
  const pen = canvas.getContext("2d")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let columns: Column[] = [];
  let height = 0;
  let scale = 1;
  let ticks = 0;
  let timer = 0;
  let font: Promise<unknown> | null = null;

  const draw = ({ x, depth }: Column, row: number, glyph: string, colour: string) => {
    const { size } = depth;
    pen.font = `500 ${size}px ${FONT}`;
    pen.fillStyle = colour;
    // The kana are mirrored, as in the film.
    pen.setTransform(GLYPHS.indexOf(glyph) < KANA ? -scale : scale, 0, 0, scale, (x + size / 2) * scale, (row + 0.5) * size * 1.1 * scale);
    pen.clearRect(-size / 2, -size * 0.55, size, size * 1.1);
    pen.fillText(glyph, 0, 0);
  };

  const tick = () => {
    ticks++;
    // Everything drawn so far fades a little, which makes the tails.
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.globalCompositeOperation = "destination-out";
    pen.fillStyle = "rgba(0, 0, 0, 0.045)";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.globalCompositeOperation = "source-over";
    for (const column of columns) {
      if (ticks % column.every) continue;
      const { depth, row, last } = column;
      if (row > 0) draw(column, row - 1, last, depth.colour);
      if (Math.random() < 0.08 && row > 6) draw(column, row - 2 - Math.floor(Math.random() * 5), pick(GLYPHS), depth.colour);
      column.last = pick(GLYPHS);
      if (row >= 0) draw(column, row, column.last, depth.head);
      column.row++;
      if (column.row * depth.size * 1.1 > height + depth.size) {
        column.row = -Math.floor(Math.random() * 40);
        column.every = pick([1, 1, 2, 2, 3]);
      }
    }
  };

  const fill = () => {
    const width = innerWidth;
    height = innerHeight;
    scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    columns = [];
    for (let x = 0; x < width; ) {
      const depth = pick(DEPTHS);
      columns.push({ x, depth, row: Math.floor(Math.random() * (height / depth.size) * 1.6 - 20), every: pick([1, 1, 2, 2, 3]), last: "0" });
      x += depth.size;
    }
    for (let i = 0; i < 70; i++) tick(); // rain that is already falling
  };

  const update = () => {
    const isShown = currentTheme().id === "matrix";
    clearInterval(timer);
    canvas.classList.toggle("ready", isShown);
    if (!isShown) {
      columns = [];
      canvas.width = canvas.height = 0; // lets go of its memory
      return;
    }
    font ??= new FontFace("Matrix Rain", `url(${rainUrl})`).load().then((face) => document.fonts.add(face)).catch(() => {});
    void font.then(() => {
      clearInterval(timer);
      if (currentTheme().id !== "matrix") return;
      if (!columns.length) fill();
      if (!still.matches && !document.hidden && !isHiddenTheme()) timer = window.setInterval(tick, TICK_MS);
    });
  };
  document.body.prepend(canvas);
  let size = innerWidth;
  window.addEventListener("resize", () => {
    // Phones resize the page whenever their keyboard or address bar moves. Only redo what that uncovers.
    if (currentTheme().id !== "matrix" || (innerWidth === size && innerHeight <= height)) return;
    size = innerWidth;
    columns = [];
    update();
  });
  still.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  onThemeChange(update);
  update();
}
