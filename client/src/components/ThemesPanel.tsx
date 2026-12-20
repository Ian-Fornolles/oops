import { useEffect, useRef, useState } from "react";
import type { RoomSession } from "../collab/session.ts";
import { draw, prepare } from "../papercraft/craft.ts";
import { THEME_MODELS } from "../papercraft/themeModels.ts";
import { THEMES, type Theme } from "../themes.ts";

const [WIDTH, HEIGHT] = [92, 78];
const RESTING = -26;

/** A theme's model, which turns while the button is pointed at. */
function ThemeButton({ theme, disabled, onPick }: { theme: Theme; disabled: boolean; onPick(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const turned = useRef(RESTING);
  const [isTurning, setIsTurning] = useState(false);
  useEffect(() => {
    const shape = THEME_MODELS[theme.id]();
    const paint = () => draw(prepare(canvas.current!, WIDTH, HEIGHT), shape, { turned: turned.current, tipped: 14, unit: 33, x: WIDTH / 2, y: HEIGHT / 2 }, "#1a1a24", 0.8);
    paint();
    if (!isTurning || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      frame = requestAnimationFrame(step);
      turned.current += Math.min(50, now - last) * 0.11;
      last = now;
      paint();
    });
    return () => {
      cancelAnimationFrame(frame);
      turned.current = RESTING;
    };
  }, [theme, isTurning]);
  return (
    <button
      type="button"
      className="theme-model"
      disabled={disabled}
      aria-label={`Change everyone here to ${theme.name}`}
      onClick={onPick}
      onPointerEnter={() => setIsTurning(true)}
      onPointerLeave={() => setIsTurning(false)}
      onFocus={() => setIsTurning(true)}
      onBlur={() => setIsTurning(false)}
    >
      <canvas ref={canvas} style={{ width: WIDTH, height: HEIGHT }} aria-hidden="true" />
      {theme.name}
    </button>
  );
}

/** Admins only. The server checks that again for every change. */
export function ThemesPanel({ session, disabled }: { session: RoomSession; disabled: boolean }) {
  return (
    <div className="themes">
      <p>Only admins see this. Pick a theme, and everyone in this room changes to it at once.</p>
      <div className="theme-models">
        {THEMES.map((theme) => <ThemeButton key={theme.id} theme={theme} disabled={disabled} onPick={() => session.control({ type: "theme", theme: theme.id })} />)}
      </div>
    </div>
  );
}
