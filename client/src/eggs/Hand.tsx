import { useEffect, useState } from "react";
import { play } from "../sounds.ts";
import { GoldenKey } from "./GoldenKey.tsx";
import { keyring } from "./switches.ts";

/** A bone from 0,0 upwards, knobbly at both ends. */
const bone = (long: number, wide: number) => {
  const w = wide / 2;
  return `M${-w} ${-w * 0.3}Q${-w * 1.2} ${w * 0.7} 0 ${w * 0.4}Q${w * 1.2} ${w * 0.7} ${w} ${-w * 0.3}Q${w * 0.5} ${-w * 1.6} ${w * 0.45} ${-long / 2}Q${w * 0.45} ${-long + w * 1.6} ${w * 0.85} ${-long + w * 0.2}Q${w * 1.1} ${-long - w * 0.8} 0 ${-long - w * 0.35}Q${-w * 1.1} ${-long - w * 0.8} ${-w * 0.85} ${-long + w * 0.2}Q${-w * 0.45} ${-long + w * 1.6} ${-w * 0.45} ${-long / 2}Q${-w * 0.5} ${-w * 1.6} ${-w} ${-w * 0.3}Z`;
};
const tip = (long: number, wide: number) => {
  const w = wide / 2;
  return `M${-w} ${-w * 0.3}Q${-w * 1.2} ${w * 0.7} 0 ${w * 0.4}Q${w * 1.2} ${w * 0.7} ${w} ${-w * 0.3}Q${w * 0.4} ${-long * 0.45} ${w * 0.6} ${-long * 0.8}Q0 ${-long * 1.2} ${-w * 0.6} ${-long * 0.8}Q${-w * 0.4} ${-long * 0.45} ${-w} ${-w * 0.3}Z`;
};

/** Cut into the copper: a few strokes down the shaded side. */
const Cuts = ({ long, wide }: { long: number; wide: number }) => (
  <path className="cuts" d={Array.from({ length: Math.max(2, Math.floor(long / 6)) }, (_, i) => `M${wide * 0.1} ${-long * 0.16 - i * 5}l${wide * 0.2} -2.500`).join("")} />
);

interface Finger {
  x: number;
  y: number;
  turn: number;
  /** The bones, from the palm out, with their widths. */
  bones: [number, number][];
}
const FINGERS: Finger[] = [
  { x: 78, y: 222, turn: -52, bones: [[42, 13], [34, 12], [24, 10]] },
  { x: 86, y: 208, turn: -13, bones: [[62, 12], [44, 12], [28, 10], [20, 9]] },
  { x: 98, y: 204, turn: -2, bones: [[62, 12], [49, 12], [32, 10], [22, 9]] },
  { x: 110, y: 206, turn: 9, bones: [[57, 11], [44, 11], [29, 10], [20, 8]] },
  { x: 121, y: 212, turn: 21, bones: [[50, 10], [33, 10], [21, 9], [17, 8]] },
];
const WRIST = [[84, 226, 9, 7], [98, 222, 8, 7], [112, 224, 8, 7], [122, 230, 6, 6], [90, 238, 8, 6], [104, 237, 8, 7], [117, 241, 6, 5]];

function Joint({ bones: [[long, wide], ...rest], isFirst = false }: { bones: [number, number][]; isFirst?: boolean }) {
  const shape = (
    <>
      <path d={rest.length ? bone(long, wide) : tip(long, wide)} />
      <Cuts long={long} wide={wide} />
      {rest.length > 0 && <g transform={`translate(0 ${-long - 4})`}><Joint bones={rest} /></g>}
    </>
  );
  return isFirst ? shape : <g className="knuckle">{shape}</g>;
}

const Bones = ({ hasKey }: { hasKey: boolean }) => (
  <svg viewBox="0 0 200 370" className={hasKey ? "bones holding" : "bones"}>
    <g transform="translate(90 400) rotate(-2)"><path d={bone(150, 22)} /><Cuts long={150} wide={22} /></g>
    <g transform="translate(116 400) rotate(2)"><path d={bone(146, 18)} /><Cuts long={146} wide={18} /></g>
    <g className="palm">
      {WRIST.map(([x, y, rx, ry], i) => <ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} />)}
      {FINGERS.map(({ x, y, turn, bones }, i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${turn})`} style={{ "--delay": `${i * -0.09}s` } as React.CSSProperties}><Joint bones={bones} isFirst /></g>
      ))}
    </g>
  </svg>
);

type Stage = "waving" | "hiding" | "bringing" | "giving";
const STAY_MS: Record<Stage, number> = { waving: 20_000, hiding: 900, bringing: 9_000, giving: 3_200 };

/** Goth's visitor: it waves from below the page. Click it, and it fetches something to keep. */
export function Hand({ onDone }: { onDone(): void }) {
  const [stage, setStage] = useState<Stage>("waving");
  const [hadKey] = useState(keyring.isOn);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const next = () => {
      if (isLeaving || stage === "giving") return onDone();
      if (stage === "waving") return setIsLeaving(true);
      if (stage === "hiding") return hadKey ? onDone() : setStage("bringing");
      setStage("giving"); // left hanging, it lets go of the key by itself
    };
    const timer = setTimeout(next, isLeaving ? 900 : STAY_MS[stage]);
    return () => clearTimeout(timer);
  }, [stage, isLeaving, hadKey, onDone]);
  useEffect(() => {
    if (stage !== "giving") return;
    keyring.set(true);
    play("save");
  }, [stage]);

  const isDown = isLeaving || stage === "hiding" || stage === "giving";
  return (
    <aside className={`hand ${stage}`} aria-label="A skeleton's hand">
      {stage === "giving" && (
        <>
          <span className="hand-gift"><GoldenKey /></span>
          <p className="hand-note" role="status">You got a golden key. It is in your settings.</p>
        </>
      )}
      <button
        type="button"
        key={stage === "bringing" || stage === "giving" ? "key" : "wave"}
        className={isDown ? "hand-arm down" : "hand-arm"}
        aria-label={stage === "bringing" ? "Take the golden key" : "Wave back"}
        disabled={isDown}
        onClick={() => setStage(stage === "bringing" ? "giving" : "hiding")}
      >
        <Bones hasKey={stage === "bringing" || stage === "giving"} />
        {stage === "bringing" && <GoldenKey />}
      </button>
    </aside>
  );
}
