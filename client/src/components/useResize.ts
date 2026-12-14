import { useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

const KEY_STEP = 16;

/** Size and handle props for a resizable panel that grows rightwards (x) or upwards (y). */
export function useResize(axis: "x" | "y", { initial, min, max }: { initial: number; min: number; max: number }) {
  const [size, setSize] = useState(initial);
  const clamp = (value: number) => Math.max(min, Math.min(max, value));
  const along = (event: { clientX: number; clientY: number }) => (axis === "x" ? event.clientX : -event.clientY);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const handle = event.currentTarget;
    const start = along(event);
    const move = (e: PointerEvent) => setSize(clamp(size + along(e) - start));
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("lostpointercapture", () => handle.removeEventListener("pointermove", move), { once: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const [shrink, grow] = axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowDown", "ArrowUp"];
    if (event.key !== shrink && event.key !== grow) return;
    event.preventDefault();
    setSize(clamp(size + (event.key === grow ? KEY_STEP : -KEY_STEP)));
  };

  const handle = {
    onPointerDown,
    onKeyDown,
    tabIndex: 0,
    role: "separator",
    "aria-orientation": axis === "x" ? ("vertical" as const) : ("horizontal" as const),
    "aria-valuenow": size,
    "aria-valuemin": min,
    "aria-valuemax": max,
  };
  return [size, handle] as const;
}
