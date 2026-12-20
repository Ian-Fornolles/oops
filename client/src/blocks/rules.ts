/** The rules of the falling blocks, apart from how they look or are controlled. Rows count from the top. */

export const COLUMNS = 10;
export const ROWS = 18;
const LOCK_SECONDS = 0.5;
/** Moving a landed piece gives it more time, but not for ever. */
const MAX_NUDGES = 14;
export const CLEAR_SECONDS = 0.36;
const LINES_PER_LEVEL = 10;
const POINTS = [0, 100, 300, 500, 800];

/** Each piece as it first appears. A letter for each kind, which also picks its pattern. */
const SHAPES = [
  ["....", "IIII", "....", "...."],
  ["OO", "OO"],
  [".T.", "TTT", "..."],
  [".SS", "SS.", "..."],
  ["ZZ.", ".ZZ", "..."],
  ["J..", "JJJ", "..."],
  ["..L", "LLL", "..."],
];
export type Cell = [x: number, y: number];

/** The cells of a piece after some quarter turns. */
export function cellsOf(kind: number, turns: number): Cell[] {
  const shape = SHAPES[kind];
  const last = shape.length - 1;
  const cells: Cell[] = [];
  shape.forEach((row, y) =>
    [...row].forEach((letter, x) => {
      if (letter === ".") return;
      let at: Cell = [x, y];
      for (let i = 0; i < turns; i++) at = [last - at[1], at[0]];
      cells.push(at);
    }),
  );
  return cells;
}

export interface Piece {
  /** Different for every piece, so that a swipe knows when its piece has landed. */
  id: number;
  kind: number;
  turns: number;
  x: number;
  y: number;
}

export type Happening = "move" | "turn" | "land" | "line" | "level" | "over";

export class Blocks {
  /** The kind in each cell, or -1. */
  board: number[][] = Array.from({ length: ROWS }, () => new Array<number>(COLUMNS).fill(-1));
  piece: Piece;
  next: number;
  score = 0;
  lines = 0;
  level = 1;
  isOver = false;
  /** Full rows, while they flash before they go. */
  clearing: { rows: number[]; left: number } | null = null;
  private bag: number[] = [];
  private count = 0;
  private fall = 0;
  private landed = 0;
  private nudges = 0;
  private tell: (what: Happening) => void;
  private random: () => number;

  constructor(tell: (what: Happening) => void, random = Math.random) {
    this.tell = tell;
    this.random = random;
    this.next = this.draw();
    this.piece = this.create();
  }

  /** Seven at a time in a random order, so no kind stays away for long. */
  private draw(): number {
    if (!this.bag.length) {
      this.bag = SHAPES.map((_, kind) => kind);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  private create(): Piece {
    const kind = this.next;
    this.next = this.draw();
    this.fall = this.landed = this.nudges = 0;
    return { id: ++this.count, kind, turns: 0, x: Math.floor((COLUMNS - SHAPES[kind].length) / 2), y: kind === 0 ? -1 : 0 };
  }

  fits({ kind, turns, x, y }: Piece): boolean {
    return cellsOf(kind, turns).every(([cx, cy]) => {
      const [column, row] = [x + cx, y + cy];
      return column >= 0 && column < COLUMNS && row < ROWS && (row < 0 || this.board[row][column] < 0);
    });
  }

  private get canMove() {
    return !this.isOver && !this.clearing;
  }

  private change(to: Partial<Piece>): boolean {
    const moved = { ...this.piece, ...to };
    if (!this.canMove || !this.fits(moved)) return false;
    this.piece = moved;
    if (this.landed && this.nudges < MAX_NUDGES) {
      this.nudges++;
      this.landed = 0;
    }
    return true;
  }

  canGo(dx: number): boolean {
    return this.canMove && this.fits({ ...this.piece, x: this.piece.x + dx });
  }

  move(dx: number): boolean {
    const moved = this.change({ x: this.piece.x + dx });
    if (moved) this.tell("move");
    return moved;
  }

  turn(by: 1 | -1): boolean {
    const turns = (this.piece.turns + by + 4) % 4;
    // Beside a wall or another piece it steps aside, if that is enough.
    for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]])
      if (this.change({ turns, x: this.piece.x + dx, y: this.piece.y + dy })) {
        this.tell("turn");
        return true;
      }
    return false;
  }

  /** One row down by hand. */
  lower(): boolean {
    const moved = { ...this.piece, y: this.piece.y + 1 };
    if (!this.canMove || !this.fits(moved)) return false;
    this.piece = moved;
    this.fall = 0;
    this.score++;
    return true;
  }

  /** Where the piece would land. */
  get floor(): number {
    let { y } = this.piece;
    while (this.fits({ ...this.piece, y: y + 1 })) y++;
    return y;
  }

  drop() {
    if (!this.canMove) return;
    const { floor } = this;
    this.score += (floor - this.piece.y) * 2;
    this.piece = { ...this.piece, y: floor };
    this.settle();
  }

  private settle() {
    const { kind, turns, x, y } = this.piece;
    const cells = cellsOf(kind, turns);
    if (cells.some(([, cy]) => y + cy < 0)) return this.end();
    for (const [cx, cy] of cells) this.board[y + cy][x + cx] = kind;
    const rows = this.board.flatMap((row, i) => (row.every((cell) => cell >= 0) ? [i] : []));
    if (!rows.length) {
      this.tell("land");
      return this.bring();
    }
    this.clearing = { rows, left: CLEAR_SECONDS };
    this.tell("line");
  }

  private bring() {
    this.piece = this.create();
    if (!this.fits(this.piece)) this.end();
  }

  private end() {
    this.isOver = true;
    this.tell("over");
  }

  private removeRows(rows: number[]) {
    const left = this.board.filter((_, i) => !rows.includes(i));
    this.board = [...rows.map(() => new Array<number>(COLUMNS).fill(-1)), ...left];
    this.score += POINTS[rows.length] * this.level;
    this.lines += rows.length;
    const level = 1 + Math.floor(this.lines / LINES_PER_LEVEL);
    if (level > this.level) this.tell("level");
    this.level = level;
    this.bring();
  }

  /** Seconds a piece takes for each row. */
  get pace(): number {
    return Math.max(0.06, 0.8 * 0.84 ** (this.level - 1));
  }

  tick(seconds: number) {
    if (this.isOver) return;
    if (this.clearing) {
      this.clearing.left -= seconds;
      if (this.clearing.left > 0) return;
      const { rows } = this.clearing;
      this.clearing = null;
      return this.removeRows(rows);
    }
    if (!this.fits({ ...this.piece, y: this.piece.y + 1 })) {
      this.fall = 0;
      this.landed += seconds;
      if (this.landed >= LOCK_SECONDS) this.settle();
      return;
    }
    this.landed = 0;
    this.fall += seconds;
    while (this.fall >= this.pace && this.fits({ ...this.piece, y: this.piece.y + 1 })) {
      this.fall -= this.pace;
      this.piece = { ...this.piece, y: this.piece.y + 1 };
    }
  }
}
