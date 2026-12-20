import gothVideo from "./assets/goth.mp4";
import vaporwaveVideo from "./assets/vaporwave.mp4";
import xpVideo from "./assets/xp.mp4";
import { currentTheme, isAway, onThemeChange, type ThemeId } from "./themes.ts";

/** Hello Kitty is an animated picture and Country, GameBoy, Ukiyo-e and Blueprint are pictures, which need only the CSS. Matrix is drawn by rain.ts, Country's leaves by leaves.ts, and what moves in Glacial and Steampunk by scenery.ts. */
const VIDEOS: Partial<Record<ThemeId, string>> = { xp: xpVideo, goth: gothVideo, vaporwave: vaporwaveVideo };

/**
 * Plays the theme's looping artwork behind the site. The page's CSS already shows its first
 * frame, so that still stays up while the video loads, if it cannot play, and for
 * people who asked their device for less motion or less data.
 */
export function startBackground() {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return;

  const video = document.createElement("video");
  video.className = "background";
  video.setAttribute("aria-hidden", "true");
  video.tabIndex = -1;
  video.muted = true; // browsers only start silent videos by themselves
  video.loop = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.addEventListener("playing", () => video.classList.add("ready"));

  let showing: ThemeId | null = null;
  const update = () => {
    const { id } = currentTheme();
    if (still.matches) {
      video.pause();
      video.classList.remove("ready");
    } else if (document.hidden || isAway()) video.pause();
    else {
      if (showing !== id) {
        video.classList.remove("ready");
        const source = VIDEOS[id];
        if (source) video.src = source;
        else {
          video.removeAttribute("src");
          video.load(); // lets go of the last theme's video
        }
        showing = id;
      }
      if (VIDEOS[id]) video.play().catch(() => {}); // refused, for example in a phone's battery saver
    }
  };
  document.body.prepend(video);
  still.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  onThemeChange(() => {
    video.classList.remove("ready"); // the old theme's artwork must not linger over the new still
    update();
  });
  update();
}
