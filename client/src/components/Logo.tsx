import { useRef, useSyncExternalStore } from "react";
import gearUrl from "../assets/gear-brass.webp";
import { changeTheme, currentTheme, nextTheme, onThemeChange } from "../themes.ts";

export const useTheme = () => useSyncExternalStore(onThemeChange, currentTheme);

const Bow = () => (
  <svg className="logo-bow" viewBox="0 0 48 34" aria-hidden="true">
    <g fill="#e8386d" stroke="#8a1f45" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M22 17C15 5 6 1 3 5c-3 5-2 19 0 24 3 4 12 0 19-12Z" />
      <path d="M26 17C33 5 42 1 45 5c3 5 2 19 0 24-3 4-12 0-19-12Z" />
      <circle cx="24" cy="17" r="6.5" />
    </g>
  </svg>
);

const Flake = () => (
  <svg className="logo-flake" viewBox="-20 -20 40 40" fill="none" stroke="#2f86aa" strokeWidth={3.4} strokeLinecap="round" aria-hidden="true">
    {[0, 60, 120].map((turn) => <path key={turn} transform={`rotate(${turn})`} d="M0 -17V17M-5 -14l5 5 5-5M-5 14l5-5 5 5" />)}
  </svg>
);

const SECRET_CLICKS = 20;
const SECRET_PAUSE_MS = 10_000;

/** The site's name. Clicking it moves on to the next theme. Keep clicking, and something else happens. */
export function Logo({ onSecret }: { onSecret?(): void }) {
  const theme = useTheme();
  const clicks = useRef({ count: 0, at: 0, from: theme });
  const click = () => {
    const now = performance.now();
    const { count, at, from } = clicks.current;
    clicks.current = now - at > SECRET_PAUSE_MS ? { count: 1, at: now, from: theme } : { count: count + 1, at: now, from };
    if (!onSecret || clicks.current.count < SECRET_CLICKS) return changeTheme();
    changeTheme(from); // all that clicking was not about the theme
    onSecret();
  };
  return (
    <button
      type="button"
      className="logo"
      aria-label={`OOPs! Theme: ${theme.name}. Switch to ${nextTheme().name}`}
      title={`Theme: ${theme.name}. Click for ${nextTheme().name}.`}
      onClick={click}
    >
      {/* Blackletter capital Os look like Ds, so that theme has lowercase ones drawn larger. */}
      <span className="logo-o">{theme.id === "goth" ? "oo" : <><span>O</span><span>O</span></>}</span>Ps<span className="logo-mark">!</span>
      {theme.id === "kitty" && <Bow />}
      {theme.id === "glacial" && <Flake />}
      {theme.id === "steampunk" && <img className="logo-gear" src={gearUrl} alt="" />}
    </button>
  );
}
