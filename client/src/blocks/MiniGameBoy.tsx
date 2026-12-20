import { goTo } from "../themes.ts";
import "./blocks.css";

/** The tiny handheld in GameBoy's settings. Pressing it opens the game. */
export function MiniGameBoy() {
  return (
    <button type="button" className="mini-gameboy" aria-label="Play a game of falling blocks" onClick={() => goTo("blocks")}>
      <svg viewBox="0 0 26 40" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="#0f380f" d="M1 0h24v1h1v36h-1v1h-1v1h-2v1H1v-1H0V1h1z" />
        <path fill="#c8ccb4" d="M1 1h24v35h-1v1h-1v1h-2v1H1z" />
        <path fill="#9aa088" d="M1 3h24v1H1zM24 4h1v32h-1z" />
        <path fill="#4b5563" d="M3 5h20v15h-1v1H3z" />
        <path fill="#9bbc0f" d="M6 7h14v11H6z" />
        <g className="mini-blocks"><path fill="#0f380f" d="M11 7h2v4h2v2h-4z" /></g>
        <path fill="#306230" d="M6 16h4v-2h2v2h3v2H6zM17 14h3v4h-3z" />
        <path fill="#7d1445" d="M4 10h1v1H4z" />
        <path fill="#20242c" d="M5 24h3v3h3v3H8v3H5v-3H2v-3h3z" />
        <path fill="#7d1445" d="M19 24h4v4h-4zM14 27h4v4h-4z" />
        <path fill="#70755f" d="M8 35h3v1H8zM13 35h3v1h-3zM19 33h1v4h-1zM21 32h1v4h-1z" />
      </svg>
      <span>It still turns on.</span>
    </button>
  );
}
