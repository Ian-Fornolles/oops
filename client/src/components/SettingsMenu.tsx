import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { MiniGameBoy } from "../blocks/MiniGameBoy.tsx";
import { GoldenKey } from "../eggs/GoldenKey.tsx";
import { keyring } from "../eggs/switches.ts";
import type { ThemeId } from "../themes.ts";
import { useTheme } from "./Logo.tsx";

/** What opens the settings looks like something from each theme. */
export const FACES: Record<ThemeId, ReactNode> = {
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
  // A gear
  matrix: <g fill="currentColor">{Array.from({ length: 8 }, (_, i) => <path key={i} transform={`rotate(${i * 45} 9 9)`} d="M7.500 1h3l.6 3.500H6.900Z" />)}<path fillRule="evenodd" d="M9 3.300a5.700 5.700 0 1 0 0 11.400A5.700 5.700 0 0 0 9 3.300Zm0 3.200a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z" /></g>,
  // A snowflake
  glacial: <g stroke="currentColor" strokeWidth="1.500" strokeLinecap="round">{[0, 60, 120].map((turn) => <path key={turn} transform={`rotate(${turn} 9 9)`} d="M9 1.200v15.600M6.800 2.600 9 4.800l2.200-2.200M6.800 15.400 9 13.200l2.200 2.200" />)}</g>,
  // A direction pad
  gameboy: <g fill="currentColor" shapeRendering="crispEdges"><path fillRule="evenodd" d="M6 1h6v5h5v6h-5v5H6v-5H1V6h5V1Zm2 7v2h2V8H8Z" /></g>,
  // A cast gear, with spokes
  steampunk: <g fill="currentColor">{Array.from({ length: 10 }, (_, i) => <path key={i} transform={`rotate(${i * 36} 9 9)`} d="M7.900.6h2.200l.5 3H7.400Z" />)}<path fillRule="evenodd" d="M9 2.600a6.400 6.400 0 1 0 0 12.800A6.400 6.400 0 0 0 9 2.600Zm0 2a4.400 4.400 0 1 1 0 8.800 4.400 4.400 0 0 1 0-8.800Z" /><path d="M8.300 4h1.400v10H8.300zM4 8.300h10v1.400H4z" /><circle cx="9" cy="9" r="2.300" /></g>,
  // A name seal, with a wave cut into it
  ukiyoe: <g><path fill="#c83e2b" d="M1.600 1.300 16 .9l1 .9.2 14.400-1.100.9L2 17.200l-1.100-.9L.8 2.200Z" /><path fill="#fff3e0" d="M3 14.800V12.500C3.900 7.600 6.800 4 10.700 4c3 0 4.600 2 4.400 4.300-.8-1-1.800-1.100-2.400-.4-.7-.9-1.900-.5-2.100.5-.9-.4-1.700.5-1.200 1.700.8 1.900 3.300 2.500 5.700 2.100v2.600Z" /><path stroke="#c83e2b" strokeWidth="1" d="M4.300 14.500c.6-3.200 2-5.400 4-6.500" /></g>,
  // A pair of compasses over a ruler
  blueprint: <g stroke="currentColor" strokeWidth="1.300" strokeLinecap="round" strokeLinejoin="round"><path d="M9 .8v1.400M8.300 4.700 4.200 12.600M9.700 4.700l4.100 7.900M5.700 9.600c2 1.300 4.600 1.300 6.600 0" /><circle cx="9" cy="3.600" r="1.400" /><path d="M1.500 14.200h15v2.900h-15zM4.500 14.400v1.200M7.500 14.400v1.200M10.500 14.400v1.200M13.500 14.400v1.200" /></g>,
};

/** One button, at the top right, for everything that is not needed all the time. */
export function SettingsMenu({ children, corner = false }: { children: ReactNode; corner?: boolean }) {
  const theme = useTheme();
  const hasKey = useSyncExternalStore(keyring.onChange, keyring.isOn);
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
          <div className="settings-panel" role="group" aria-label="Settings">{children}{theme.id === "gameboy" && <MiniGameBoy />}{hasKey && <p className="golden-key"><GoldenKey /> Golden key</p>}</div>
        </>
      )}
    </div>
  );
}
