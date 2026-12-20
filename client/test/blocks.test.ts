import assert from "node:assert/strict";
import test from "node:test";
import { Blocks, CLEAR_SECONDS, cellsOf, COLUMNS, ROWS, type Happening } from "../src/blocks/rules.ts";

const create = () => {
  const heard: Happening[] = [];
  let seed = 5;
  return { heard, game: new Blocks((what) => heard.push(what), () => (seed = (seed * 16807) % 2147483647) / 2147483647) };
};

test("every piece has four cells whichever way it is turned", () => {
  for (let kind = 0; kind < 7; kind++) for (let turns = 0; turns < 4; turns++) assert.equal(new Set(cellsOf(kind, turns).map(String)).size, 4);
});

test("a piece stays between the walls and lands on the floor", () => {
  const { game, heard } = create();
  while (game.move(-1));
  while (game.move(1));
  const { kind, turns, x } = game.piece;
  assert.equal(Math.max(...cellsOf(kind, turns).map(([cx]) => x + cx)), COLUMNS - 1);
  game.drop();
  assert.equal(game.board[ROWS - 1].filter((cell) => cell >= 0).length > 0, true);
  assert.equal(heard.at(-1), "land");
  assert.equal(game.piece.id, 2);
});

test("a full row flashes, goes, and lets what is above it down", () => {
  const { game, heard } = create();
  game.board[ROWS - 1].fill(1);
  game.board[ROWS - 2][0] = 3;
  for (let x = 0; x < COLUMNS; x++) game.board[ROWS - 1][x] = 1;
  game.drop();
  assert.deepEqual(game.clearing?.rows, [ROWS - 1]);
  assert.equal(game.move(1), false);
  game.tick(CLEAR_SECONDS + 0.01);
  assert.equal(game.lines, 1);
  assert.equal(game.board.length, ROWS);
  assert.equal(game.board[ROWS - 1][0], 3);
  assert.ok(heard.includes("line"));
});

test("a landed piece can still be moved for a moment, but not for ever", () => {
  const { game } = create();
  while (game.lower());
  const { id } = game.piece;
  for (let i = 0; i < 400 && game.piece.id === id; i++) {
    game.move(i % 2 ? 1 : -1);
    game.tick(0.05);
  }
  assert.notEqual(game.piece.id, id);
});

test("the game ends when the pile reaches the top", () => {
  const { game, heard } = create();
  for (let i = 0; i < 100 && !game.isOver; i++) game.drop();
  assert.equal(game.isOver, true);
  assert.equal(heard.at(-1), "over");
  assert.equal(game.move(1), false);
});
