import { useEffect, useRef, useState } from "react";
import { Pixels } from "./Pixels.tsx";
import { eggSwitch } from "./switches.ts";

/** Windows XP's helper: a notepad, living in a Notepad. */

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

type Topic = keyof typeof TALK;

const STAY_MS = 30_000;
const THINK_MS = 650;
const LETTER_MS = 16;

const row = (fill: string) => `o${fill.repeat(20)}o`;
/** Drawn by the pixel. Every letter is one of the colours below. */
const BODY = [
  "...g..g..g..g..g..g...",
  "...G..G..G..G..G..G...",
  "oooGooGooGooGooGooGooo",
  "olbGbbGbbGbbGbbGbbGbdo",
  row("b"),
  row("D"),
  row("w"),
  row("w"),
  "owwwwwwwwwwwwwwwwwwwso",
  "owwwwwwwwwwwwwwwwwwwso",
  "owwwwwwwwwwwwwwwwwwwso",
  "owwwwwwwwwwwwwwwwwwwso",
  "owwwwwwwwwwwwwwwwwwwso",
  "owppwwwwwwwwwwwwwppwso",
  "owppwwkwwwwwwkwwwppwso",
  "owwwwwwkkkkkkwwwwwwwso",
  "owwwwwwwwwwwwwwwwwwwso",
  "ownnnnnnnnnnnnnnnnnnso",
  "owwwwwwwwwwwwwwwwwwwso",
  "ownnnnnnnnnnnnnssssoo.",
  "owwwwwwwwwwwwwwocco...",
  "ossssssssssssssoco....",
  "ooooooooooooooooo.....",
  ".....kk......kk.......",
  ".....kk......kk.......",
  "...kkkk....kkkk.......",
];
const COLOURS = {
  o: "#0a246a", g: "#c8d0e0", G: "#6b7a99", l: "#9cc3ff", b: "#3a6ee5", d: "#1f49b5", D: "#1f49b5",
  w: "#fffef2", s: "#d3dcf2", n: "#a9c1f0", k: "#10203f", p: "#ffa7a7", c: "#f3f6ff",
};
const EYES = ["kk.......kk", "kW.......kW", "kk.......kk", "kk.......kk"];
const HAND = ["..kkk.", ".kcck.", "kkccck", "kcccck", ".kkkk."];

const Sprite = () => (
  <svg viewBox="-6 -1 34 28" shapeRendering="crispEdges" aria-hidden="true">
    <g fill="#0a2a6b" opacity="0.28"><path d="M1 3h23v21H1zM3 26h14v1H3z" /></g>
    <Pixels rows={BODY} colours={COLOURS} />
    <g className="notey-eyes" transform="translate(5.500 8)"><Pixels rows={EYES} colours={{ k: "#10203f", W: "#ffffff" }} /></g>
    <g className="notey-wave"><Pixels rows={HAND} colours={{ k: "#10203f", c: "#ffffff" }} x={-6} y={9} /></g>
  </svg>
);

export function Notey({ onDone }: { onDone(): void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [topic, setTopic] = useState<Topic | null>(null);
  const [text, setText] = useState("Hi, I'm Notey!\nPick something from the menu above.");
  const [shown, setShown] = useState(0);
  const [isThinking, setIsThinking] = useState(false);
  const thinking = useRef(0);
  // Left alone, it wanders off by itself.
  useEffect(() => {
    if (isOpen) return;
    const timer = setTimeout(onDone, STAY_MS);
    return () => clearTimeout(timer);
  }, [isOpen, onDone]);
  useEffect(() => () => clearTimeout(thinking.current), []);
  // It types its answers.
  useEffect(() => {
    if (!isOpen || isThinking || shown >= text.length) return;
    const timer = setTimeout(() => setShown(shown + 1), LETTER_MS);
    return () => clearTimeout(timer);
  }, [isOpen, isThinking, shown, text]);

  const ask = (next: Topic) => {
    const others = TALK[next].filter((line) => line !== text);
    setTopic(next);
    setIsThinking(true);
    clearTimeout(thinking.current);
    thinking.current = window.setTimeout(() => {
      setText(others[Math.floor(Math.random() * others.length)]);
      setShown(0);
      setIsThinking(false);
    }, THINK_MS);
  };
  const typed = text.slice(0, shown).split("\n");
  return (
    <aside className="notey" aria-label="Notey, a helper" onKeyDown={(event) => event.key === "Escape" && onDone()}>
      {isOpen ? (
        <div className="xp-window">
          <header>
            <span>{topic ?? "Untitled"} - Notey</span>
            <button type="button" aria-label="Make Notey small" title="Minimize" onClick={() => setIsOpen(false)}><i className="xp-minimize" /></button>
            <button type="button" className="xp-close" aria-label="Close Notey" title="Close" onClick={onDone}><i /></button>
          </header>
          <div className="xp-menu">
            {(Object.keys(TALK) as Topic[]).map((name) => <button key={name} type="button" onClick={() => ask(name)}>{name}</button>)}
          </div>
          <div className="xp-page">
            <p className="spoken" aria-live="polite">{isThinking ? "" : text}</p>
            {isThinking ? (
              <div className="xp-progress"><i /></div>
            ) : (
              <p aria-hidden="true">{typed.join("\n")}<i className="xp-caret" /></p>
            )}
          </div>
          <footer>
            <button type="button" className="link" onClick={() => eggSwitch.set(false)}>Don't show surprises</button>
            <span>Ln {typed.length}, Col {typed.at(-1)!.length + 1}</span>
          </footer>
        </div>
      ) : (
        <button type="button" className="xp-balloon" onClick={() => setIsOpen(true)}>
          <b><i>i</i> Notey is ready</b>
          Need a hand with your Java? Click here.
        </button>
      )}
      <button type="button" className="notey-face" aria-expanded={isOpen} aria-label="Talk to Notey" onClick={() => setIsOpen(!isOpen)}><Sprite /></button>
    </aside>
  );
}
