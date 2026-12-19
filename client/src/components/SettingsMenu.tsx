import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ThemeId } from "../themes.ts";
import { useTheme } from "./Logo.tsx";

/** What opens the settings looks like something from each theme. */
const FACES: Record<ThemeId, ReactNode> = {
  // Four panes, like the button in the corner of every old desktop
  xp: <g transform="skewY(-6) translate(0 1.5)"><path fill="#f0653a" d="M2 3h6v6H2z" /><path fill="#8fd14a" d="M10 3h6v6h-6z" /><path fill="#5fb4ff" d="M2 11h6v6H2z" /><path fill="#ffd24a" d="M10 11h6v6h-6z" /></g>,
  // A paw
  kitty: <g fill="currentColor"><ellipse cx="9" cy="12.200" rx="4.400" ry="3.600" /><ellipse cx="3.300" cy="8" rx="1.700" ry="2.200" /><ellipse cx="6.900" cy="4.600" rx="1.700" ry="2.300" /><ellipse cx="11.100" cy="4.600" rx="1.700" ry="2.300" /><ellipse cx="14.700" cy="8" rx="1.700" ry="2.200" /></g>,
  // A skull
  goth: <path fill="currentColor" fillRule="evenodd" d="M9 1.500c-4.200 0-7 2.700-7 6.500 0 2.200 1 3.700 2.500 4.600V16.500h2v-2h1.500v2h2v-2h1.500v2h2v-3.900C15 11.700 16 10.200 16 8c0-3.800-2.800-6.500-7-6.500ZM6 6.700a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Zm6 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600ZM9 10.200l-1 2h2l-1-2Z" />,
  // A sheriff's star
  country: <g fill="currentColor"><path d="m9 1.800 2.100 4.700 5.100.5-3.800 3.500 1 5.100L9 13l-4.400 2.600 1-5.100L1.800 7l5.100-.5L9 1.800Z" /><circle cx="9" cy="1.900" r="1.300" /><circle cx="16.100" cy="7" r="1.300" /><circle cx="13.400" cy="15.500" r="1.300" /><circle cx="4.600" cy="15.500" r="1.300" /><circle cx="1.900" cy="7" r="1.300" /></g>,
  // The setting sun
  vaporwave: <path fill="currentColor" d="M9 1.500A7.500 7.500 0 0 0 1.700 7.500h14.600A7.500 7.500 0 0 0 9 1.500ZM1.500 9h15c0 .5 0 1-.1 1.400H1.600C1.500 10 1.500 9.500 1.500 9Zm.8 3.300h13.400l-.9 1.400H3.200l-.9-1.400Zm2.600 3h8.200c-1.200.8-2.600 1.200-4.100 1.200s-2.900-.4-4.100-1.200Z" />,
  // The choice between two pills, in one
  matrix: <g transform="rotate(-45 9 9)"><path fill="#ff4d5e" d="M9 5H5a4 4 0 0 0 0 8h4Z" /><path fill="#4d9dff" d="M9 5h4a4 4 0 0 1 0 8H9Z" /><path stroke="#fff" strokeWidth="1.200" strokeLinecap="round" d="M5 7h7.500" opacity="0.7" /></g>,
};

/** One button that keeps everything else out of the way on a phone. */
export function SettingsMenu({ children, corner = false }: { children: ReactNode; corner?: boolean }) {
  const theme = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      button.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);
  return (
    <div className={corner ? "settings corner" : "settings"}>
      <button ref={button} type="button" className="settings-button" aria-label="Settings" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        <svg width="22" height="22" viewBox="0 0 18 18" fill="none" aria-hidden="true">{FACES[theme.id]}</svg>
      </button>
      {isOpen && (
        <>
          <div className="scrim clear" onClick={() => setIsOpen(false)} />
          <div className="settings-panel" role="group" aria-label="Settings">{children}</div>
        </>
      )}
    </div>
  );
}
