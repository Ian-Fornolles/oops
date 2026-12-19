import { useState, type CSSProperties, type PointerEvent } from "react";

/** A thumb stick, for phones. */
export function Stick({ onMove }: { onMove(x: number, z: number): void }) {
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
