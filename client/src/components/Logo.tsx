import { useSyncExternalStore } from "react";
import { changeTheme, currentTheme, nextTheme, onThemeChange } from "../themes.ts";

export const useTheme = () => useSyncExternalStore(onThemeChange, currentTheme);

const Bow = () => (
  <svg className="logo-bow" viewBox="0 0 48 34" aria-hidden="true">
    <g fill="#a6e9fb" stroke="#8148b8" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M22 17C15 5 6 1 3 5c-3 5-2 19 0 24 3 4 12 0 19-12Z" />
      <path d="M26 17C33 5 42 1 45 5c3 5 2 19 0 24-3 4-12 0-19-12Z" />
      <circle cx="24" cy="17" r="6.5" />
    </g>
  </svg>
);

/** The site's name. Clicking it moves on to the next theme. */
export function Logo() {
  const theme = useTheme();
  return (
    <button
      type="button"
      className="logo"
      aria-label={`OOPs! Theme: ${theme.name}. Switch to ${nextTheme().name}`}
      title={`Theme: ${theme.name}. Click for ${nextTheme().name}.`}
      onClick={changeTheme}
    >
      {/* Blackletter capital Os look like Ds, so that theme has lowercase ones drawn larger. */}
      <span className="logo-o">{theme.id === "goth" ? "oo" : <><span>O</span><span>O</span></>}</span>Ps<span className="logo-mark">!</span>
      {theme.id === "kitty" && <Bow />}
    </button>
  );
}
