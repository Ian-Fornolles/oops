import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { overPage } from "../places/overlay.ts";
import { playCue } from "../sounds.ts";
import { CELL, createPainter, FONT, WIDTH, type View } from "./paint.ts";
import { Blocks as Rules } from "./rules.ts";
import "./blocks.css";

const BEST = "oops.blocks.best";
const isTouch = matchMedia("(pointer: coarse)").matches;

/** Held down, a direction first waits, so that a tap moves one cell, and then repeats. */
const REPEAT_AFTER = 0.17;
const REPEAT = 0.045;
const SOFT_REPEAT = 0.04;

type Press = "left" | "right" | "down" | "drop" | "turn" | "back" | "start";
const KEYS: Record<string, Press> = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowDown: "down", KeyS: "down", ArrowUp: "turn", KeyW: "turn", KeyX: "turn", KeyZ: "back", Space: "drop", Enter: "start", KeyP: "start",
};

/** Swipes shorter than this many pixels are taps. */
const SLOP = 9;
const FLICK = 0.75; // pixels per millisecond, downwards

interface Swipe {
  id: number;
  /** The piece it holds. When that lands, a downward swipe is over. */
  piece: number;
  x: number;
  y: number;
  at: number;
  way: "across" | "down" | null;
  /** The finger and the column that belong together. They move apart when something is in the way. */
  anchor: { x: number; column: number };
  lowered: number;
  trail: { y: number; at: number }[];
  /** How far the finger is from the middle of its column, in cells. */
  lean: number;
}

/** Everything that happens between the buttons and the rules. React only draws the case around it. */
function createPlayer(canvas: HTMLCanvasElement, say: (text: string) => void) {
  const paint = createPainter(canvas);
  let best = Number(localStorage.getItem(BEST)) || 0;
  let state: View["state"] = "title";
  let swipe: Swipe | null = null;
  const held = new Map<Press, number>();
  const game = { now: create() };
  const at = { x: game.now.piece.x, y: game.now.piece.y, id: 0 };
  let last = performance.now();
  let frame = 0;

  function create(): Rules {
    return new Rules((what) => {
      playCue(what);
      if (what !== "over") return;
      state = "over";
      swipe = null;
      held.clear();
      say(`Game over. Your score is ${game.now.score}.`);
      if (game.now.score > best) localStorage.setItem(BEST, String((best = game.now.score)));
    });
  }

  const start = () => {
    if (state === "playing") {
      state = "paused";
      say("Paused");
    } else {
      if (state !== "paused") game.now = create();
      state = "playing";
      say("Playing");
    }
    held.clear();
    playCue("press");
  };

  const press = (what: Press) => {
    if (held.has(what)) return; // the keyboard repeats by itself; this does it better
    if (what === "start") return start();
    if (state !== "playing") return;
    const rules = game.now;
    if (what === "left" || what === "right") {
      held.delete(what === "left" ? "right" : "left");
      rules.move(what === "left" ? -1 : 1);
    } else if (what === "down") rules.lower();
    else if (what === "drop") rules.drop();
    else rules.turn(what === "turn" ? 1 : -1);
    held.set(what, what === "down" ? SOFT_REPEAT : REPEAT_AFTER);
  };
  const release = (what: Press) => void held.delete(what);

  const repeat = (seconds: number) => {
    for (const [what, left] of held) {
      if (what !== "left" && what !== "right" && what !== "down") continue;
      let wait = left - seconds;
      while (wait <= 0) {
        if (what === "down") game.now.lower();
        else game.now.move(what === "left" ? -1 : 1);
        wait += what === "down" ? SOFT_REPEAT : REPEAT;
      }
      held.set(what, wait);
    }
  };

  // ---------------------------------------------------------------- swiping, anywhere that is not a button
  const area = canvas.closest<HTMLElement>(".blocks")!;
  const cellSize = () => (canvas.getBoundingClientRect().width / WIDTH) * CELL;

  const touch = (event: PointerEvent) => {
    if (swipe || (event.target as Element).closest("button")) return;
    const { pointerId: id, clientX: x, clientY: y, timeStamp } = event;
    swipe = { id, piece: game.now.piece.id, x, y, at: timeStamp, way: null, anchor: { x, column: game.now.piece.x }, lowered: 0, trail: [{ y, at: timeStamp }], lean: 0 };
  };
  const slide = (event: PointerEvent) => {
    if (!swipe || swipe.id !== event.pointerId || state !== "playing") return;
    const { clientX: x, clientY: y, timeStamp } = event;
    const rules = game.now;
    const cell = cellSize();
    if (swipe.piece !== rules.piece.id) {
      // A new piece has come. A finger moving sideways takes it along; one moving down must not drop it too.
      if (swipe.way !== "across") return;
      swipe.piece = rules.piece.id;
      swipe.anchor = { x, column: rules.piece.x };
    }
    if (!swipe.way) {
      const [dx, dy] = [Math.abs(x - swipe.x), y - swipe.y];
      if (Math.max(dx, Math.abs(dy)) < SLOP) return;
      swipe.way = dx >= Math.abs(dy) ? "across" : "down";
      swipe.anchor = { x, column: rules.piece.x }; // from here, so the piece does not jump
      swipe.y = y;
    }
    swipe.trail.push({ y, at: timeStamp });
    while (swipe.trail.length > 2 && timeStamp - swipe.trail[0].at > 80) swipe.trail.shift();
    if (swipe.way === "down") {
      while (y - swipe.y > (swipe.lowered + 1) * cell && rules.lower()) swipe.lowered++;
      return;
    }
    const wanted = () => swipe!.anchor.column + (x - swipe!.anchor.x) / cell;
    while (Math.round(wanted()) !== rules.piece.x) {
      const way = Math.round(wanted()) > rules.piece.x ? 1 : -1;
      if (rules.move(way)) continue;
      // Against a wall the column follows the finger, so that turning back works at once.
      swipe.anchor = { x: x - way * cell * 0.45, column: rules.piece.x };
      break;
    }
    swipe.lean = wanted() - rules.piece.x;
  };
  const lift = (event: PointerEvent) => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const { way, piece, at: since, trail } = swipe;
    swipe = null;
    if (event.type === "pointercancel") return;
    if (!way) {
      if (state !== "playing") start();
      else if (event.timeStamp - since < 350) game.now.turn(1);
      return;
    }
    if (state !== "playing" || way !== "down" || piece !== game.now.piece.id) return;
    const speed = (event.clientY - trail[0].y) / Math.max(1, event.timeStamp - trail[0].at);
    if (speed > FLICK) game.now.drop();
  };

  // ---------------------------------------------------------------- every picture
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "playing") {
      repeat(seconds);
      game.now.tick(seconds);
    }
    const { piece } = game.now;
    let x = piece.x;
    if (swipe?.way === "across" && swipe.piece === piece.id) {
      // Under the finger between two columns, unless something is there.
      const way = swipe.lean > 0 ? 1 : -1;
      x += game.now.canGo(way) ? Math.max(-0.5, Math.min(0.5, swipe.lean)) : 0;
    }
    if (at.id !== piece.id) Object.assign(at, { x: piece.x, y: piece.y, id: piece.id });
    at.x += (x - at.x) * (1 - Math.exp(-seconds * 38));
    at.y += (piece.y - at.y) * (1 - Math.exp(-seconds * 30));
    paint({ game: game.now, at, state, best, isTouch, seconds: now / 1000 });
  };

  const pause = () => {
    held.clear();
    if (state === "playing") start();
  };
  const onHide = () => document.hidden && pause();
  const onKeyDown = (event: KeyboardEvent) => {
    const what = KEYS[event.code];
    if (!what || event.ctrlKey || event.metaKey || event.altKey) return;
    // Enter and space press the button that has the focus, if that is not the case's own.
    if (event.target instanceof HTMLElement && event.target.matches(".blocks-back") && (event.code === "Enter" || event.code === "Space")) return;
    event.preventDefault();
    if (!event.repeat) press(what);
  };
  const onKeyUp = (event: KeyboardEvent) => KEYS[event.code] && release(KEYS[event.code]);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", pause);
  document.addEventListener("visibilitychange", onHide);
  area.addEventListener("pointerdown", touch);
  // On the window, because a swipe may leave the page.
  window.addEventListener("pointermove", slide);
  window.addEventListener("pointerup", lift);
  window.addEventListener("pointercancel", lift);
  void document.fonts.load(FONT).catch(() => {});
  frame = requestAnimationFrame(draw);

  return {
    press,
    release,
    stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", onHide);
      area.removeEventListener("pointerdown", touch);
      window.removeEventListener("pointermove", slide);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
    },
  };
}

/** The handheld from GameBoy's settings, life-size. */
export default function Blocks({ onLeave }: { onLeave(): void }) {
  const screen = useRef<HTMLCanvasElement>(null);
  const place = useRef<HTMLElement>(null);
  const player = useRef<ReturnType<typeof createPlayer> | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    player.current = createPlayer(screen.current!, setStatus);
    place.current!.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onLeave();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      player.current?.stop();
    };
  }, [onLeave]);

  const button = (what: Press, label: string, className: string, text?: string) => (
    <button
      type="button"
      tabIndex={-1}
      className={className}
      aria-label={label}
      onPointerDown={(event: ReactPointerEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        player.current?.press(what);
      }}
      onPointerUp={() => player.current?.release(what)}
      onPointerCancel={() => player.current?.release(what)}
      onLostPointerCapture={() => player.current?.release(what)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {text}
    </button>
  );
  return overPage(
    <main ref={place} tabIndex={-1} className="blocks">
      <button type="button" className="blocks-back" onClick={onLeave}>◄ Back</button>
      <div className="handheld">
        <div className="handheld-bezel">
          <p aria-hidden="true">DOT MATRIX WITH OOPS! SOUND</p>
          <i className="handheld-light" />
          <canvas ref={screen} role="img" aria-label="A game of falling blocks" />
        </div>
        <p className="handheld-name" aria-hidden="true">OOPs! <b>GAME BOX</b></p>
        <div className="pad">
          {button("turn", "Turn", "pad-up")}
          {button("left", "Left", "pad-left")}
          <i />
          {button("right", "Right", "pad-right")}
          {button("down", "Down", "pad-down")}
        </div>
        <div className="handheld-round">
          {button("drop", "Drop", "round-b", "B")}
          {button("turn", "Turn", "round-a", "A")}
        </div>
        <div className="handheld-slim">{button("start", "Start or pause", "slim", "START")}</div>
        <div className="handheld-speaker" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</div>
      </div>
      <p className="blocks-help">{isTouch ? "Swipe to move · tap to turn · drag down to lower · flick down to drop" : "← → move · ↑ or X turn · Z turn back · ↓ lower · Space drop · Enter pause · Esc leave"}</p>
      <p className="spoken" role="status">{status}</p>
    </main>,
  );
}
