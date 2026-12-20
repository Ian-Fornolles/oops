import { useEffect, useRef, useState } from "react";
import { draw, prepare } from "../papercraft/craft.ts";
import { HANGING } from "../papercraft/hangingModels.ts";
import { playCue } from "../sounds.ts";
import { between, many, vars } from "./random.ts";

/** Seconds they stay, with the time it takes to let them down and pull them up again. */
export const MOBILE_SECONDS = 32;

function create() {
  const count = Math.min(6, Math.max(2, Math.floor(innerWidth / 210)));
  const order = many(HANGING.length, (i) => i).sort(() => Math.random() - 0.5);
  // One in each stretch of the ceiling, so that they do not swing into each other.
  return many(count, (i) => ({
    make: HANGING[order[i]], x: ((i + between(0.35, 0.65)) / count) * 100, size: between(104, 138), string: between(16, innerHeight * 0.16), wait: between(0, 1.6), sway: between(3.2, 5), turned: between(0, 360), speed: between(14, 26) * (i % 2 ? 1 : -1),
  }));
}

function Mobile({ mobile }: { mobile: ReturnType<typeof create>[number] }) {
  const { size, string } = mobile;
  const canvas = useRef<HTMLCanvasElement>(null);
  const push = useRef(0);
  const [flicks, setFlicks] = useState(0);
  useEffect(() => {
    const shape = mobile.make();
    let { turned } = mobile;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      frame = requestAnimationFrame(step);
      if (now - last < 30) return;
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      turned += (mobile.speed + push.current) * seconds;
      push.current *= 1 - seconds * 1.1;
      draw(prepare(canvas.current!, size, size), shape, { turned, tipped: 9, unit: size * 0.36, x: size / 2, y: size * 0.52 }, "#12306a", 1.1);
    });
    return () => cancelAnimationFrame(frame);
  }, [mobile, size]);
  return (
    <div className="mobile" style={{ left: `${mobile.x}%`, ...vars({ "--drop": `${-(string + size + 30)}px`, "--wait": `${mobile.wait}s`, "--stay": `${MOBILE_SECONDS - 2}s`, "--sway": `${mobile.sway}s` }) }}>
      {/* A new key starts the swing again. */}
      <div key={flicks} className={flicks ? "mobile-swing flicked" : "mobile-swing"} style={vars({ "--long": `${string}px` })}>
        <i className="mobile-string" style={{ height: string + size * 0.17 }} />
        <button
          type="button"
          tabIndex={-1}
          className="mobile-model"
          onPointerDown={(event) => {
            event.preventDefault(); // the code keeps the keyboard
            push.current = 620 * Math.sign(mobile.speed);
            setFlicks((count) => count + 1);
            playCue("twang");
          }}
        >
          <canvas ref={canvas} style={{ width: size, height: size }} />
        </button>
      </div>
    </div>
  );
}

/** Blueprint's surprise: home-made models let down on strings. They turn slowly, and can be flicked. */
export function Mobiles() {
  // In the workspace they hang from the bar, and everywhere else from the top of the page.
  const [top] = useState(() => document.querySelector(".toolbar")?.getBoundingClientRect().bottom ?? 0);
  const [mobiles] = useState(create);
  return <div className="ceiling" style={{ top }}>{mobiles.map((mobile, i) => <Mobile key={i} mobile={mobile} />)}</div>;
}
