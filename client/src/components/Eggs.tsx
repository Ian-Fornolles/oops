import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import bustUrl from "../assets/bust.webp";
import { createSwitch } from "../sounds.ts";
import { isHiddenTheme, onThemeChange, type ThemeId } from "../themes.ts";
import { CloseIcon } from "./icons.tsx";
import { useTheme } from "./Logo.tsx";

/** Whether the themes' little surprises may appear. */
export const eggSwitch = createSwitch("oops.surprises", true);

const between = (low: number, high: number) => low + Math.random() * (high - low);
const many = <T,>(count: number, make: (i: number) => T) => Array.from({ length: count }, (_, i) => make(i));
const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties;

// Each picks its random numbers once, when it appears, so a redraw does not make anything jump.

function Tumbleweed() {
  const [style] = useState(() => vars({ "--size": `${between(54, 84)}px` }));
  return (
    <div className="tumbleweed" style={style}>
      <div className="tumbleweed-bounce">
        <svg viewBox="-50 -50 100 100" fill="none" strokeLinecap="round">
          {many(14, (i) => (
            <ellipse
              key={i}
              rx={44 - (i % 4) * 5}
              ry={14 + ((i * 7) % 5) * 6}
              transform={`rotate(${i * 26}) translate(${(i % 3) - 1} ${((i * 2) % 5) - 2})`}
              stroke={["#c9955a", "#8a5a33", "#e0b377", "#6b4426"][i % 4]}
              strokeWidth={i % 3 ? 1.8 : 2.6}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}

function Hearts() {
  const [hearts] = useState(() =>
    many(18, (i) =>
      vars({
        "--x": `${(i + Math.random()) * (100 / 18)}vw`,
        "--size": `${between(12, 26)}px`,
        "--fall": `${between(8, 12)}s`,
        "--wait": `${between(0, 5)}s`,
        "--sway": `${between(-40, 40)}px`,
        "--tint": ["#ff6fa5", "#ff9dc0", "#e8386d", "#ffb9d2"][i % 4],
      }),
    ),
  );
  return hearts.map((style, i) => (
    <svg key={i} className="heart" style={style} viewBox="0 0 32 29">
      <path d="M16 28C5 19 1 14 1 8.500a7.500 7.500 0 0 1 15-2.500 7.500 7.500 0 0 1 15 2.500C31 14 27 19 16 28Z" />
    </svg>
  ));
}

function Bats() {
  const [bats] = useState(() =>
    many(7, (i) =>
      vars({
        "--y": `${between(8, 42)}vh`,
        "--size": `${between(22, 46)}px`,
        "--wait": `${i * 0.35 + between(0, 0.5)}s`,
        "--flap": `${between(0.22, 0.34)}s`,
        "--drop": `${between(-12, 12)}vh`,
      }),
    ),
  );
  return bats.map((style, i) => (
    <div key={i} className="bat" style={style}>
      <svg viewBox="0 0 64 30">
        <path d="M32 9l-2.500-5-1.500 6C22 4 12 2 1 7c6 2 8 6 8 11 4-3 8-2 10 2 3-3 7-2 9 1l4 8 4-8c2-3 6-4 9-1 2-4 6-5 10-2 0-5 2-9 8-11C52 2 42 4 36 10l-1.500-6Z" />
      </svg>
    </div>
  ));
}

function Bust() {
  const [style] = useState(() => vars({ "--y": `${between(12, 34)}vh` }));
  return (
    <div className="bust" style={style}>
      <div className="bust-float">
        <img src={bustUrl} alt="" />
        <img src={bustUrl} alt="" className="bust-glitch" />
      </div>
    </div>
  );
}

/** Follow it. */
function Rabbit() {
  return (
    <div className="rabbit">
      <svg viewBox="0 0 64 56">
        <path d="M44 20c-2-8-3-18 1-19 4 0 4 9 4 15 2-6 5-13 8-12 4 2-1 12-4 17 5 3 8 7 8 11 0 4-4 6-9 6-1 4-3 7-5 9l5 2c2 1 1 4-1 4H41c-2 0-2-2-1-3l1-3c-5 1-10 1-14 0l3 3c1 2 0 3-2 3H14c-3 0-3-3-1-4l3-1c-4-3-6-7-6-11-4 1-8-1-8-5s4-6 8-4c4-9 12-13 21-12 5 0 9 2 13 4Z" />
        <circle cx="52" cy="28" r="1.800" />
      </svg>
    </div>
  );
}

// ------------------------------------------------- Windows XP's helper

const TALK = {
  "Java tip": [
    "Compare text with a.equals(b). With == you only ask whether it is the very same object.",
    "Type sout or main in the editor and pick the suggestion. I hate typing too, and I'm made of paper.",
    "10 / 4 is 2 in Java, because both are whole numbers. Write 10 / 4.0 to get 2.5.",
    "A list starts counting at 0, so its last item is at size() - 1.",
    "Scanner's nextInt() leaves the Enter key behind. Call nextLine() once before reading text.",
    "for (String name : names) goes through a list without any counting.",
  ],
  Joke: [
    "Why do Java programmers wear glasses? Because they don't C#.",
    "I would tell you a joke about null, but there's no point to it.",
    "There are 10 kinds of people: those who read binary and those who don't.",
    "My favourite exercise? Running. Compiling is just the stretching.",
    "A program walks into a bar. NullPointerException: bar was never opened.",
  ],
  "Give me an idea": [
    "Try a number guessing game: pick a secret number and say higher or lower.",
    "Write a program that tells whether a word reads the same backwards.",
    "Make a calculator that keeps going until you type quit.",
    "Draw a pyramid of stars, as tall as the number someone types.",
    "Set a timer for 15 minutes and finish just one method. Small is good!",
  ],
  Shortcuts: [
    "Ctrl+Enter runs your program.",
    "Ctrl+S saves a copy you can go back to, under Backups.",
    "Ctrl+Space shows suggestions for what you're typing.",
    "Ctrl+/ turns the line you're on into a comment, and back.",
  ],
} as const;

const STAY_MS = 25_000;

function Notey({ onDone }: { onDone(): void }) {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState("Hi, I'm Notey! What can I do for you?");
  // Left alone, it wanders off by itself.
  useEffect(() => {
    if (open) return;
    const timer = setTimeout(onDone, STAY_MS);
    return () => clearTimeout(timer);
  }, [open, onDone]);

  const say = (lines: readonly string[]) => {
    const others = lines.filter((line) => line !== said);
    setSaid(others[Math.floor(Math.random() * others.length)]);
  };
  return (
    <aside className="notey" aria-label="Notey, a helper" onKeyDown={(event) => event.key === "Escape" && onDone()}>
      {open ? (
        <div className="notey-bubble">
          <p aria-live="polite">{said}</p>
          <div className="notey-choices">
            {Object.entries(TALK).map(([name, lines]) => <button key={name} type="button" onClick={() => say(lines)}>{name}</button>)}
          </div>
          <button type="button" className="link" onClick={() => eggSwitch.set(false)}>Don't show surprises</button>
        </div>
      ) : (
        <p className="notey-hint">Psst! Click me.</p>
      )}
      <div className="notey-body">
        <button type="button" className="notey-face" aria-expanded={open} aria-label="Talk to Notey" onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 64 78" aria-hidden="true">
            <path d="M7 9h50v62H7z" fill="#0a2a6b" opacity="0.25" transform="translate(3 3)" />
            <path d="M6 8h52v62H6z" fill="#fffef2" stroke="#245edb" strokeWidth="2.5" />
            <path d="M6 8h52v10H6z" fill="#3f86f3" stroke="#245edb" strokeWidth="2.5" />
            <path d="M11 56h42M11 63h42" stroke="#b7cdf2" strokeWidth="2" />
            <path d="M14 3v9M23 3v9M32 3v9M41 3v9M50 3v9" stroke="#7f8ea8" strokeWidth="3" strokeLinecap="round" />
            <g className="notey-eyes" fill="#0b2350"><ellipse cx="23" cy="32" rx="3.500" ry="5" /><ellipse cx="41" cy="32" rx="3.500" ry="5" /></g>
            <path d="M18 42c5 9 23 9 28 0" fill="none" stroke="#0b2350" strokeWidth="3" strokeLinecap="round" />
            <circle cx="15" cy="41" r="3.500" fill="#ff9d9d" opacity="0.7" /><circle cx="49" cy="41" r="3.500" fill="#ff9d9d" opacity="0.7" />
          </svg>
        </button>
        <button type="button" className="icon notey-close" aria-label="Close Notey" title="Close" onClick={onDone}><CloseIcon /></button>
      </div>
    </aside>
  );
}

// --------------------------------------------------------- when they come

interface Egg {
  Show(props: { onDone(): void }): React.ReactNode;
  /** How long it takes to pass by. Without this it leaves by itself. */
  seconds?: number;
  /** The shortest and longest time between two visits. */
  pause: [number, number];
  /** Fine for people who asked for less motion. */
  still?: boolean;
}

const EGGS: Record<ThemeId, Egg> = {
  xp: { Show: Notey, pause: [240, 480], still: true },
  kitty: { Show: Hearts, seconds: 17.5, pause: [90, 210] },
  goth: { Show: Bats, seconds: 12, pause: [90, 210] },
  country: { Show: Tumbleweed, seconds: 13, pause: [75, 180] },
  vaporwave: { Show: Bust, seconds: 22, pause: [100, 220] },
  matrix: { Show: Rabbit, seconds: 10.5, pause: [90, 210] },
};
const FIRST_PAUSE: [number, number] = [20, 50];

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const onMotionChange = (listener: () => void) => {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
};

function Visits({ egg: { Show, seconds, pause } }: { egg: Egg }) {
  const [visit, setVisit] = useState({ count: 0, here: false });
  const [leave] = useState(() => () => setVisit(({ count }) => ({ count, here: false })));
  useEffect(() => {
    if (visit.here) {
      if (!seconds) return;
      const timer = setTimeout(leave, seconds * 1000);
      return () => clearTimeout(timer);
    }
    const [low, high] = visit.count ? pause : FIRST_PAUSE;
    let timer = 0;
    const wait = (ms: number) => {
      timer = window.setTimeout(() => {
        if (document.hidden) wait(10_000); // nobody would see it
        else setVisit(({ count }) => ({ count: count + 1, here: true }));
      }, ms);
    };
    wait(between(low, high) * 1000);
    return () => clearTimeout(timer);
  }, [visit, seconds, pause, leave]);

  if (!visit.here) return null;
  return seconds ? <div className="egg" aria-hidden="true"><Show onDone={leave} /></div> : <Show onDone={leave} />;
}

/** Now and then, each theme has a small surprise. Nothing here takes clicks or focus, except Notey's own buttons. */
export function Eggs() {
  const theme = useTheme();
  const isOn = useSyncExternalStore(eggSwitch.onChange, eggSwitch.isOn);
  const isStill = useSyncExternalStore(onMotionChange, () => motion.matches);
  const isHidden = useSyncExternalStore(onThemeChange, isHiddenTheme);
  const egg = EGGS[theme.id];
  if (!isOn || isHidden || (isStill && !egg.still)) return null;
  return <Visits key={theme.id} egg={egg} />; // the key drops the last theme's timers and pictures
}
