import { useState } from "react";
import { play } from "../sounds.ts";
import { between, many, vars } from "./random.ts";

const TWIGS = ["#4a2c16", "#6b4426", "#8a5a33", "#a87642", "#c9955a", "#e6bf85"];

/** A ball of dry branches: dark and dense behind, light and loose in front, with ends sticking out. */
function weave() {
  const point = (angle: number, reach: number) => [Math.cos(angle) * reach, Math.sin(angle) * reach];
  return many(96, (i) => {
    const depth = i / 96;
    const angle = between(0, 7);
    const sweep = between(0.7, 2.3) * (Math.random() < 0.5 ? -1 : 1);
    const [ax, ay] = point(angle, between(12, 42));
    const [bx, by] = point(angle + sweep / 2, between(34, 52));
    const [cx, cy] = point(angle + sweep, i % 6 ? between(20, 43) : between(45, 49));
    const fork = point(angle + sweep + 0.16, Math.hypot(cx, cy) + between(-1, 4));
    const f = (n: number) => n.toFixed(1);
    return {
      d: `M${f(ax)} ${f(ay)}Q${f(bx)} ${f(by)} ${f(cx)} ${f(cy)}${i % 3 ? "" : `M${f((bx + cx) / 2)} ${f((by + cy) / 2)}L${f(fork[0])} ${f(fork[1])}`}`,
      stroke: TWIGS[Math.min(5, Math.floor(depth * 4 + between(0, 2)))],
      strokeWidth: 2.4 - depth * 1.3,
    };
  });
}

const PIECES = 34;
const DUST = 9;

/** Country's passer-by. It can be shot. */
export function Tumbleweed({ onDone }: { onDone(): void }) {
  const [size] = useState(() => between(84, 118));
  const [twigs] = useState(weave);
  const [hit, setHit] = useState<{ x: number; y: number } | null>(null);
  const [pieces] = useState(() =>
    many(PIECES, (i) => {
      const angle = (i / PIECES) * 6.28 + between(-0.2, 0.2);
      const far = between(60, 240);
      return vars({
        "--dx": `${Math.cos(angle) * far}px`, "--dy": `${Math.sin(angle) * far * 0.7 - 70}px`, "--spin": `${between(-900, 900)}deg`,
        "--long": `${between(12, 34)}px`, "--tint": TWIGS[1 + (i % 5)], "--time": `${between(0.8, 1.5)}s`,
      });
    }),
  );
  if (hit)
    return (
      <div className="burst" style={{ left: hit.x, top: hit.y }}>
        <svg className="burst-flash" viewBox="-50 -50 100 100">
          <path fill="#ffd76a" d={`M${many(20, (i) => `${(Math.cos(i * 0.314) * (i % 2 ? 22 : 48)).toFixed(1)} ${(Math.sin(i * 0.314) * (i % 2 ? 22 : 48)).toFixed(1)}`).join("L")}Z`} />
          <circle r="17" fill="#fff6d8" />
        </svg>
        {many(DUST, (i) => <i key={i} className="burst-dust" style={vars({ "--dx": `${Math.cos(i * 0.7) * 85}px`, "--dy": `${Math.sin(i * 0.7) * 38}px` })} />)}
        {pieces.map((style, i) => (
          <svg key={i} className="burst-twig" style={style} viewBox="0 0 30 12"><path d={i % 2 ? "M1 10Q12 1 29 4M14 4l5-3" : "M1 3Q14 12 29 7M18 9l4 3"} /></svg>
        ))}
      </div>
    );
  return (
    <button
      type="button"
      tabIndex={-1}
      className="tumbleweed"
      style={vars({ "--size": `${size}px` })}
      onPointerDown={(event) => {
        event.preventDefault(); // the code keeps the keyboard
        const { left, top, width, height } = event.currentTarget.querySelector("svg")!.getBoundingClientRect();
        play("enter");
        setHit({ x: left + width / 2, y: top + height / 2 });
        setTimeout(onDone, 1700);
      }}
    >
      <span className="tumbleweed-bounce">
        <svg viewBox="-54 -54 108 108" fill="none" strokeLinecap="round">
          <circle r="38" fill="#2e1a0c" opacity="0.5" stroke="none" />
          {twigs.map((twig, i) => <path key={i} {...twig} />)}
        </svg>
        <i className="tumbleweed-shade" />
      </span>
      <i className="tumbleweed-shadow" />
    </button>
  );
}
