import blueprintUrl from "../assets/scenes/blueprint.webp";
import countryUrl from "../assets/scenes/country.webp";
import gameboyUrl from "../assets/scenes/gameboy.webp";
import glacialUrl from "../assets/scenes/glacial.webp";
import gothUrl from "../assets/scenes/goth.webp";
import kittyUrl from "../assets/scenes/kitty.webp";
import matrixUrl from "../assets/scenes/matrix.webp";
import steampunkUrl from "../assets/scenes/steampunk.webp";
import ukiyoeUrl from "../assets/scenes/ukiyoe.webp";
import vaporwaveUrl from "../assets/scenes/vaporwave.webp";
import xpUrl from "../assets/scenes/xp.webp";
import type { RoomSession } from "../collab/session.ts";
import { THEMES, type ThemeId } from "../themes.ts";

/** A wide strip of each theme's world. */
const SCENES: Record<ThemeId, string> = {
  xp: xpUrl, kitty: kittyUrl, goth: gothUrl, country: countryUrl, vaporwave: vaporwaveUrl, matrix: matrixUrl,
  glacial: glacialUrl, gameboy: gameboyUrl, steampunk: steampunkUrl, ukiyoe: ukiyoeUrl, blueprint: blueprintUrl,
};

/** Admins only. The server checks that again for every change. */
export function ThemesPanel({ session, disabled }: { session: RoomSession; disabled: boolean }) {
  return (
    <div className="themes">
      <p>Only admins see this. Pick a theme, and everyone in this room changes to it at once.</p>
      <div className="theme-scenes">
        {THEMES.map(({ id, name }) => (
          <button key={id} type="button" className="theme-scene" disabled={disabled} aria-label={`Change everyone here to ${name}`} onClick={() => session.control({ type: "theme", theme: id })}>
            <img src={SCENES[id]} alt="" draggable={false} />
            <span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
