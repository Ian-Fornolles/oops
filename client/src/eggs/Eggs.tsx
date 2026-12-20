import { useEffect, useState, useSyncExternalStore } from "react";
import bustUrl from "../assets/bust.webp";
import { useTheme } from "../components/Logo.tsx";
import { goTo, isAway, onThemeChange, type ThemeId } from "../themes.ts";
import { Gear } from "./Gear.tsx";
import { Hand } from "./Hand.tsx";
import { Icicles } from "./Icicles.tsx";
import { MOBILE_SECONDS, Mobiles } from "./Mobiles.tsx";
import { Notey } from "./Notey.tsx";
import { Quiz } from "./Quiz.tsx";
import { between, vars } from "./random.ts";
import { Sweets } from "./Sweets.tsx";
import { SEA_SECONDS } from "./sea.ts";
import { eggSwitch } from "./switches.ts";
import { Tumbleweed } from "./Tumbleweed.tsx";
import { Waves } from "./Waves.tsx";

// Each surprise picks its random numbers once, when it appears, so a redraw does not make anything jump.

/** Vaporwave's statue is also a way in. */
function Bust() {
  const [style] = useState(() => vars({ "--y": `${between(12, 34)}vh` }));
  return (
    <button type="button" tabIndex={-1} className="bust" style={style} title="Touch the statue" onClick={() => goTo("dream")}>
      <span className="bust-float">
        <img src={bustUrl} alt="" />
        <img src={bustUrl} alt="" className="bust-glitch" />
      </span>
    </button>
  );
}

interface Egg {
  Show(props: { onDone(): void }): React.ReactNode;
  /** How long it takes to pass by. Without this it leaves by itself, and can be reached with the keyboard. */
  seconds?: number;
  /** Seconds until the first visit, and between later ones: the shortest and the longest. */
  first: [number, number];
  pause: [number, number];
  /** Fine for people who asked for less motion. */
  still?: boolean;
}

/** The more a surprise asks of people, the less often it comes: sweets just fall, a quiz wants an answer. */
const EGGS: Partial<Record<ThemeId, Egg>> = {
  kitty: { Show: Sweets, seconds: 18.5, first: [20, 45], pause: [80, 180] },
  country: { Show: Tumbleweed, seconds: 14, first: [45, 100], pause: [200, 400] },
  vaporwave: { Show: Bust, seconds: 22, first: [60, 120], pause: [300, 600] },
  goth: { Show: Hand, first: [80, 160], pause: [420, 840], still: true },
  xp: { Show: Notey, first: [90, 180], pause: [600, 1080], still: true },
  matrix: { Show: Quiz, first: [240, 480], pause: [1080, 2100], still: true },
  glacial: { Show: Icicles, first: [30, 60], pause: [180, 360] },
  steampunk: { Show: Gear, first: [45, 100], pause: [240, 480] },
  ukiyoe: { Show: Waves, seconds: SEA_SECONDS, first: [40, 90], pause: [240, 480] },
  blueprint: { Show: Mobiles, seconds: MOBILE_SECONDS, first: [30, 70], pause: [200, 420] },
  // GameBoy's does not pop up: it waits in the settings.
};

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const onMotionChange = (listener: () => void) => {
  motion.addEventListener("change", listener);
  return () => motion.removeEventListener("change", listener);
};

function Visits({ egg: { Show, seconds, first, pause } }: { egg: Egg }) {
  const [visit, setVisit] = useState({ count: 0, here: false });
  const [leave] = useState(() => () => setVisit(({ count }) => ({ count, here: false })));
  useEffect(() => {
    if (visit.here) {
      if (!seconds) return;
      const timer = setTimeout(leave, seconds * 1000);
      return () => clearTimeout(timer);
    }
    const [low, high] = visit.count ? pause : first;
    let timer = 0;
    const wait = (ms: number) => {
      timer = window.setTimeout(() => {
        if (document.hidden) wait(10_000); // nobody would see it
        else setVisit(({ count }) => ({ count: count + 1, here: true }));
      }, ms);
    };
    wait(between(low, high) * 1000);
    return () => clearTimeout(timer);
  }, [visit, seconds, first, pause, leave]);

  if (!visit.here) return null;
  return seconds ? <div className="egg" aria-hidden="true"><Show onDone={leave} /></div> : <Show onDone={leave} />;
}

/** Now and then, each theme has a small surprise. None takes the keyboard away from what people are doing. */
export function Eggs() {
  const theme = useTheme();
  const isOn = useSyncExternalStore(eggSwitch.onChange, eggSwitch.isOn);
  const isStill = useSyncExternalStore(onMotionChange, () => motion.matches);
  const isElsewhere = useSyncExternalStore(onThemeChange, isAway);
  const egg = EGGS[theme.id];
  if (!egg || !isOn || isElsewhere || (isStill && !egg.still)) return null;
  return <Visits key={theme.id} egg={egg} />; // the key drops the last theme's timers and pictures
}
