import * as THREE from "three";
import countryUrl from "../assets/country-wide.webp";
import gameboyUrl from "../assets/gameboy.png";
import glacialUrl from "../assets/glacial.webp";
import gothUrl from "../assets/goth.webp";
import kittyUrl from "../assets/kitty.webp";
import steampunkUrl from "../assets/steampunk.webp";
import ukiyoeUrl from "../assets/ukiyoe.webp";
import blueprintUrl from "../assets/blueprint.webp";
import vaporwaveUrl from "../assets/vaporwave.webp";
import xpUrl from "../assets/xp.webp";
import { currentTheme, type ThemeId } from "../themes.ts";
import { picture } from "./textures.ts";

const WALLPAPERS: Partial<Record<ThemeId, string>> = { xp: xpUrl, kitty: kittyUrl, goth: gothUrl, country: countryUrl, vaporwave: vaporwaveUrl, glacial: glacialUrl, gameboy: gameboyUrl, steampunk: steampunkUrl, ukiyoe: ukiyoeUrl, blueprint: blueprintUrl };
const WIDTH = 320;
const HEIGHT = 240;

/** The laptop's picture: a small painting of the page that waits underneath, in whichever theme the visitor came from. */
export function startPagePicture(): THREE.CanvasTexture {
  const { id } = currentTheme();
  const style = getComputedStyle(document.documentElement);
  const colour = (name: string) => /#[0-9a-f]{3,8}/i.exec(style.getPropertyValue(name))?.[0] ?? "#888";
  // As much of the screen as the zoom will show the real page on, or one would jump when it takes over.
  const scale = Math.min(WIDTH / innerWidth, HEIGHT / innerHeight) * 0.98;
  const [width, height] = [innerWidth * scale, innerHeight * scale];
  const where = (selector: string) =>
    [...document.querySelectorAll(`#root .landing ${selector}`)].map((part) => {
      const at = part.getBoundingClientRect();
      return [at.x * scale, at.y * scale, at.width * scale, at.height * scale] as const;
    });
  const paint = (pen: CanvasRenderingContext2D, wallpaper?: HTMLImageElement) => {
    pen.resetTransform();
    pen.fillStyle = "#0c0c0e";
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    pen.translate((WIDTH - width) / 2, (HEIGHT - height) / 2);
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, width, height);
    pen.clip();
    pen.fillStyle = colour("--page");
    pen.fillRect(0, 0, width, height);
    if (wallpaper) {
      const cover = Math.max(width / wallpaper.width, height / wallpaper.height);
      pen.drawImage(wallpaper, (width - wallpaper.width * cover) / 2, (height - wallpaper.height * cover) / 2, wallpaper.width * cover, wallpaper.height * cover);
    } else {
      pen.font = "8px monospace";
      for (let i = 0; i < 600; i++) {
        pen.fillStyle = ["#0f7a35", "#17b04c", "#2bea6b"][i % 3];
        pen.fillText("0123456789ABCDEF"[(i * 7) % 16], ((i * 37) % 40) * 8, (i * 53) % HEIGHT);
      }
    }
    const line = id === "vaporwave" ? "#ff8be6" : colour("--line");
    const boxes = (selector: string, fill: string) => {
      for (const at of where(selector)) {
        pen.fillStyle = fill;
        pen.fillRect(...at);
        pen.strokeStyle = line;
        pen.strokeRect(...at);
      }
    };
    boxes(".card", colour("--solid"));
    boxes(".card input", colour("--raised"));
    boxes(".card button:not(.link, .icon, .logo, .recent button)", colour("--raised"));
    boxes(".card .primary", colour("--primary"));
    pen.fillStyle = colour("--muted");
    for (const [x, y, w, h] of where(".lead, .landing .field > span, .landing .recent li span")) pen.fillRect(x, y + h * 0.4, w * 0.8, 1.5);
    pen.fillStyle = { xp: "#1d52c4", kitty: "#ff6fa5", goth: "#e6e2d8", country: "#b5561c", vaporwave: "#ff8be6", matrix: "#3dff7c", glacial: "#1f6f94", gameboy: "#0f380f", steampunk: "#d4af37", ukiyoe: "#132230", blueprint: "#ffffff" }[id];
    const drawn = document.querySelector<HTMLImageElement>(".logo-drawn");
    for (const [x, y, w, h] of where(".logo")) {
      if (drawn?.complete) {
        pen.drawImage(drawn, x, y, w, h);
        continue;
      }
      pen.font = `${id === "goth" ? 400 : 800} ${h * 0.8}px ${style.getPropertyValue("--title")}`;
      pen.fillText("OOPs!", x, y + h * 0.8, w);
    }
    pen.restore();
  };
  const texture = picture(WIDTH, HEIGHT, paint);
  const url = WALLPAPERS[id];
  if (url) {
    const image = new Image();
    image.onload = () => {
      paint((texture.image as HTMLCanvasElement).getContext("2d")!, image);
      texture.needsUpdate = true;
    };
    image.src = url;
  }
  return texture;
}
