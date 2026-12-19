import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from "react";
import "@fontsource/libre-franklin/latin-100.css";
import { DEFAULT_TAG, MAX_TAG, metres, type Score } from "../../../shared/whiteNoise.ts";
import { SoundToggle } from "../components/SoundToggle.tsx";
import { Connection, savedScores } from "./connection.ts";
import { Game, type View } from "./game.ts";
import "./whiteNoise.css";

interface Props {
  /** Shown above this player's orb. */
  name: string;
  onLeave(): void;
}

/** The hidden theme: a white page with a title and a button, and what lies behind it. */
export default function WhiteNoise({ name, onLeave }: Props) {
  const [started, setStarted] = useState(false);
  if (started) return <Exploration name={name || DEFAULT_TAG} onLeave={onLeave} />;
  return (
    <main className="wn wn-title">
      <h1><button type="button" title="Back to OOPs!" onClick={onLeave}>OOPs</button></h1>
      <button type="button" className="wn-start" onClick={() => setStarted(true)}>Start</button>
    </main>
  );
}

const isTouch = matchMedia("(pointer: coarse)").matches;

function Exploration({ name, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLElement>(null);
  const depth = useRef<HTMLElement>(null);
  const deepest = useRef<HTMLElement>(null);
  const game = useRef<Game | null>(null);
  const connection = useRef<Connection | null>(null);
  const reached = useRef(0);
  const [view, setView] = useState({ isOutside: false, canUseLaptop: false });
  const [status, setStatus] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(true);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<{ steps: number; isOnline: boolean } | "counting" | null>(null);

  const leave = async () => {
    if (result !== null) return;
    if (game.current) game.current.paused = true;
    if (document.pointerLockElement) document.exitPointerLock();
    if (reached.current < 1) return onLeave();
    setResult("counting");
    const steps = (await connection.current?.finish()) ?? null;
    setResult({ steps: steps ?? reached.current, isOnline: steps !== null });
  };
  // The game outlives single renders, so it calls whichever version is current.
  const leaveNow = useRef(leave);
  useEffect(() => void (leaveNow.current = leave));

  useEffect(() => {
    let seen: View | null = null;
    const onFrame = (next: View, x: number, z: number) => {
      connection.current?.move(x, z);
      reached.current = next.deepest;
      if (next.steps !== seen?.steps || next.deepest !== seen.deepest) {
        // Written straight to the page: this can change twenty times a second.
        meter.current!.style.setProperty("--depth", String(next.steps));
        depth.current!.textContent = `${metres(next.steps)} m`;
        deepest.current!.textContent = `${next.steps} steps down · deepest ${metres(next.deepest)} m`;
      }
      if (next.isOutside !== seen?.isOutside || next.canUseLaptop !== seen.canUseLaptop)
        setView({ isOutside: next.isOutside, canUseLaptop: next.canUseLaptop });
      seen = next;
    };
    let playing: Game;
    try {
      playing = new Game({ canvas: canvas.current!, tags: tags.current!, onFrame, onLaptop: () => void leaveNow.current() });
    } catch (err) {
      console.error(err);
      return setFailed(true); // no WebGL
    }
    game.current = playing;
    playing.showScores(savedScores());
    playing.look();
    const line = new Connection(name, {
      onOrbs: (orbs) => playing.setOthers(orbs), onScores: (scores) => playing.showScores(scores), onStatus: setStatus,
    });
    connection.current = line;
    const onKey = (event: KeyboardEvent) => void (event.code === "KeyQ" && !playing.paused && leaveNow.current());
    window.addEventListener("keydown", onKey);
    const help = setTimeout(() => setShowHelp(false), 14_000);
    return () => {
      clearTimeout(help);
      window.removeEventListener("keydown", onKey);
      line.close();
      playing.dispose();
    };
  }, [name]);

  const isPlaying = result === null;
  return (
    <main className="wn">
      <canvas ref={canvas} className="wn-world" aria-label="A house in an endless white space" />
      <div ref={tags} className="wn-tags" />
      {failed && <p className="wn-note wn-middle">This browser cannot draw 3D, which this place needs.</p>}
      {isPlaying && (
        <>
          {!isTouch && !failed && <i className="wn-aim" />}
          <div className="wn-corner">
            <SoundToggle hasSurprises={false} />
            <button type="button" onClick={() => void leave()}>{isTouch ? "Menu" : "Menu (Q)"}</button>
          </div>
          <div className="wn-notes" role="status">
            {showHelp && <p className="wn-note">{isTouch ? "Stick to walk · drag anywhere else to look around" : "WASD to walk · mouse to look · Shift to run · Esc frees the mouse"}</p>}
            {status && <p className="wn-note">{status}</p>}
          </div>
          {view.canUseLaptop && (
            <button type="button" className="wn-use" onClick={() => void leave()}>{isTouch ? "Use the laptop" : "E or click: use the laptop"}</button>
          )}
          {isTouch && <Stick onMove={(x, z) => void (game.current && (game.current.stick = { x, z }))} />}
        </>
      )}
      <section ref={meter} className={view.isOutside && isPlaying ? "wn-meter shown" : "wn-meter"} aria-hidden={!view.isOutside}>
        <strong ref={depth} />
        <i className="wn-ruler" />
        <small ref={deepest} />
      </section>
      {result === "counting" && <p className="wn-note wn-middle">Counting your steps…</p>}
      {result !== null && result !== "counting" && (
        <Result {...result} name={name} record={(tag) => connection.current!.record(tag)} onLeave={onLeave} />
      )}
    </main>
  );
}

interface ResultProps {
  steps: number;
  isOnline: boolean;
  name: string;
  record(name: string): Promise<{ scores: Score[]; place: number | null } | null>;
  onLeave(): void;
}

const LISTED = 10;

/** After the stairs: how far it was, and whether to put it on the list. */
function Result({ steps, isOnline, name, record, onLeave }: ResultProps) {
  const canRecord = isOnline && steps > 0;
  const [stage, setStage] = useState<"ask" | "name" | "saving" | "done">(canRecord ? "ask" : "done");
  const [tag, setTag] = useState(name === DEFAULT_TAG ? "" : name);
  const [list, setList] = useState<{ scores: Score[]; place: number | null } | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setStage("saving");
    setList(await record(tag.trim()));
    setStage("done");
  };
  return (
    <div className="wn-result" role="dialog" aria-modal="true" aria-label="Your depth">
      <p>You went down</p>
      <h2>{metres(steps)} m</h2>
      <p>{steps} {steps === 1 ? "step" : "steps"}</p>
      {!isOnline && <p>The server cannot be reached, so this one cannot go on the list.</p>}
      {stage === "ask" && (
        <>
          <p>Put it on the high score list? Everyone who comes here can see it.</p>
          <div className="wn-choices">
            <button type="button" onClick={() => setStage("name")}>Yes, record it</button>
            <button type="button" onClick={onLeave}>No, go to the menu</button>
          </div>
        </>
      )}
      {(stage === "name" || stage === "saving") && (
        <form className="wn-choices" onSubmit={save}>
          <input autoFocus required maxLength={MAX_TAG} aria-label="Your name" placeholder="Your name" value={tag} onChange={(e) => setTag(e.target.value)} />
          <button disabled={stage === "saving" || !tag.trim()}>Save</button>
        </form>
      )}
      {stage === "done" && canRecord && !list && <p role="alert">The connection dropped, so your score may not have been saved.</p>}
      {list && (
        <ol>
          {list.scores.slice(0, LISTED).map((score, i) => (
            <li key={score.seal} className={i + 1 === list.place ? "mine" : ""}><span>{i + 1}. {score.name}</span><b>{metres(score.steps)} m</b></li>
          ))}
          {(list.place === null || list.place > LISTED) && (
            <li className="mine"><span>{list.place ? `${list.place}. ${tag}` : "Not deep enough for the list this time"}</span><b>{metres(steps)} m</b></li>
          )}
        </ol>
      )}
      {stage === "done" && <button type="button" autoFocus onClick={onLeave}>Go to the menu</button>}
    </div>
  );
}

/** A thumb stick, for phones. */
function Stick({ onMove }: { onMove(x: number, z: number): void }) {
  const [at, setAt] = useState({ x: 0, y: 0 });
  const set = (x: number, y: number) => {
    setAt({ x, y });
    onMove(x, y);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, top, width } = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - left) / (width / 2) - 1;
    const y = (event.clientY - top) / (width / 2) - 1;
    const length = Math.max(1, Math.hypot(x, y));
    set(x / length, y / length);
  };
  return (
    <div
      className="wn-stick"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onPointerUp={() => set(0, 0)}
      onPointerCancel={() => set(0, 0)}
    >
      <i style={{ "--x": at.x, "--y": at.y } as CSSProperties} />
    </div>
  );
}
