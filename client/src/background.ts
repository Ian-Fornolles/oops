import gothVideo from "./assets/goth.mp4";

/**
 * Plays the looping artwork behind the site. The page's CSS already shows its first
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

  const update = () => {
    if (still.matches) {
      video.pause();
      video.classList.remove("ready");
    } else if (document.hidden) video.pause();
    else {
      if (!video.src) video.src = gothVideo;
      video.play().catch(() => {}); // refused, for example in a phone's battery saver
    }
  };
  document.body.prepend(video);
  still.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  update();
}
