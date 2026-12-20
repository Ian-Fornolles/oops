import { useEffect, useRef, useState } from "react";
import { playCue } from "../sounds.ts";
import { between, many, vars } from "./random.ts";

const SHARDS = 14;
const FALL_MS = 620;
const BREAK_MS = 1000;

interface Icicle {
  /** Where it hangs, in hundredths of the page's width. */
  x: number;
  width: number;
  length: number;
  wait: number;
  /** Seconds it takes to form, and how long it then holds on. */
  grow: number;
  hold: number;
  /** Its outline in a box of 40 by 200, and a few lines inside. */
  outline: string;
}

/** A tapering icicle, with the ripples that dripping water leaves. */
function carve() {
  const left: string[] = [];
  const right: string[] = [];
  const lean = between(-3, 3);
  for (let i = 0; i <= 9; i++) {
    const down = i / 9;
    const half = 18 * (1 - down) ** 0.75 + (i && i < 9 ? between(-1, 1.6) : 0);
    const y = (down * 196).toFixed(1);
    left.push(`${(20 + lean * down - half).toFixed(1)} ${y}`);
    right.unshift(`${(20 + lean * down + half * 0.95).toFixed(1)} ${y}`);
  }
  return `M${[...left, ...right].join("L")}Z`;
}

function create(count: number): Icicle[] {
  // One in each stretch of the edge, so that they do not grow into each other.
  return many(count, (i) => ({
    x: 4 + ((i + between(0.15, 0.85)) / count) * 92, width: between(20, 34), length: between(80, 170), wait: between(0, 9), grow: between(14, 24), hold: between(5, 12), outline: carve(),
  }));
}

function OneIcicle({ ice, top, onGone }: { ice: Icicle; top: number; onGone(): void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [isFalling, setIsFalling] = useState(false);
  const [broken, setBroken] = useState<{ x: number; y: number; tall: number } | null>(null);
  const [shards] = useState(() =>
    many(SHARDS, (i) =>
      vars({
        "--from": `${(i / SHARDS).toFixed(2)}`, "--dx": `${between(-90, 90)}px`, "--up": `${between(-70, -10)}px`, "--spin": `${between(-500, 500)}deg`, "--long": `${between(8, 22)}px`, "--time": `${between(0.6, 0.95)}s`,
      }),
    ),
  );
  const shatter = (isFloor: boolean) => {
    const at = button.current?.getBoundingClientRect();
    if (!at) return onGone();
    playCue("shatter");
    setBroken({ x: at.x + at.width / 2, y: isFloor ? innerHeight - 12 : at.y, tall: isFloor ? 10 : at.height });
  };
  useEffect(() => {
    if (isFalling || broken) return;
    const timer = setTimeout(() => setIsFalling(true), (ice.wait + ice.grow + ice.hold) * 1000);
    return () => clearTimeout(timer);
  }, [ice, isFalling, broken]);
  useEffect(() => {
    if (!isFalling || broken) return;
    const timer = setTimeout(() => shatter(true), FALL_MS);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (!broken) return;
    const timer = setTimeout(onGone, BREAK_MS);
    return () => clearTimeout(timer);
    // Only once, when it breaks.
  }, [broken]);

  if (broken)
    return (
      <div className="ice-burst" style={{ left: broken.x, top: broken.y }}>
        {shards.map((style, i) => <i key={i} style={{ ...style, top: broken.tall * (i / SHARDS) }} />)}
      </div>
    );
  return (
    <button
      ref={button}
      type="button"
      tabIndex={-1}
      className={isFalling ? "icicle falling" : "icicle"}
      style={{ left: `${ice.x}%`, top, width: ice.width, height: ice.length, ...vars({ "--wait": `${ice.wait}s`, "--grow": `${ice.grow}s`, "--late": `${ice.wait + ice.grow + ice.hold - 1.4}s`, "--drop": `${innerHeight - top - ice.length * 0.7}px` }) }}
      onPointerDown={(event) => {
        event.preventDefault(); // the code keeps the keyboard
        if (!broken) shatter(false);
      }}
    >
      <svg viewBox="0 0 40 200" preserveAspectRatio="none">
        <defs>
          <linearGradient id="icicle-ice">
            <stop stopColor="#8fcfe6" /><stop offset="0.28" stopColor="#f6fdff" /><stop offset="0.55" stopColor="#b9e2f0" /><stop offset="1" stopColor="#4f9dbd" />
          </linearGradient>
        </defs>
        <path d={ice.outline} fill="url(#icicle-ice)" fillOpacity="0.93" stroke="#2f7d9e" strokeWidth="1.500" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d="M13 6Q15 70 18 130M24 4Q25 40 23 84" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </svg>
      <i className="icicle-drip" />
    </button>
  );
}

/** Glacial's surprise: icicles slowly form under the top edge. Knock them off, or they fall by themselves. */
export function Icicles({ onDone }: { onDone(): void }) {
  // In the workspace they hang from the bar, and everywhere else from the top of the page.
  const [top] = useState(() => document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0);
  const [icicles] = useState(() => create(innerWidth < 640 ? 4 : 8));
  const [gone, setGone] = useState<number[]>([]);
  useEffect(() => {
    if (gone.length === icicles.length) onDone();
  }, [gone, icicles, onDone]);
  return (
    <div className="egg icicles" aria-hidden="true">
      {icicles.map((ice, i) => !gone.includes(i) && <OneIcicle key={i} ice={ice} top={top} onGone={() => setGone((gone) => (gone.includes(i) ? gone : [...gone, i]))} />)}
    </div>
  );
}
