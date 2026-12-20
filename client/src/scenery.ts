import { currentTheme, isAway, onThemeChange, type ThemeId } from "./themes.ts";

/** What moves in front of Glacial's and Steampunk's pictures: falling snow, and low fog with steam from the chimneys. */

const TURN = Math.PI * 2;
const between = (low: number, high: number) => low + Math.random() * (high - low);

interface Scene {
  theme: ThemeId;
  /** Dots drawn for each pixel of the page. Few dots make it as coarse as pixel art. */
  detail: number;
  /** Draws one picture. `seconds` is the time since the last one. */
  draw(pen: CanvasRenderingContext2D, width: number, height: number, seconds: number): void;
}

/** A canvas behind the page that only runs while its theme is showing. It stays out of the workspace, where people read. */
function startScene({ theme, detail, draw }: Scene) {
  const canvas = document.createElement("canvas");
  canvas.className = "background scenery";
  canvas.setAttribute("aria-hidden", "true");
  if (detail < 1) canvas.style.imageRendering = "pixelated";
  const pen = canvas.getContext("2d")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last = 0;
  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    if (now - last < 15) return; // no faster than 60 a second
    const seconds = Math.min(0.06, (now - last) / 1000);
    last = now;
    if (!canvas.clientWidth) return; // hidden behind the workspace
    const [width, height] = [Math.ceil(innerWidth * detail), Math.ceil(innerHeight * detail)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.setTransform(detail, 0, 0, detail, 0, 0);
    draw(pen, innerWidth, innerHeight, seconds);
  };
  const update = () => {
    cancelAnimationFrame(frame);
    const isShown = currentTheme().id === theme && !still.matches;
    canvas.classList.toggle("ready", isShown);
    if (!isShown) canvas.width = canvas.height = 0; // lets go of its memory
    if (!isShown || document.hidden || isAway()) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };
  document.body.prepend(canvas);
  still.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  onThemeChange(update);
  update();
}

/** A soft round spot, drawn once and then stamped, which is much cheaper than blurring. */
function spot(colour: string, middle: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext("2d")!;
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, colour);
  fade.addColorStop(middle, colour);
  fade.addColorStop(1, `${colour}00`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  return canvas;
}

// ------------------------------------------------------------ Glacial: snow

interface Flake {
  /** Where it is, as a share of the page, so it stays on it at any size. */
  x: number;
  y: number;
  /** 0 far away, 1 up close. Near flakes are bigger, faster and softer. */
  near: number;
  sway: number;
}

const createFlake = (y: number): Flake => ({ x: between(-0.1, 1.05), y, near: Math.random() ** 2, sway: between(0, TURN) });
const flakes = Array.from({ length: 260 }, () => createFlake(Math.random()));
const snow = spot("#ffffff", 0.45);
const snowShade = spot("#3f86a6", 0.2); // white snow before white ice needs an edge

function drawSnow(pen: CanvasRenderingContext2D, width: number, height: number, seconds: number) {
  const count = Math.min(flakes.length, Math.max(70, Math.round((width * height) / 4500)));
  const wind = 16 + 14 * Math.sin(performance.now() / 4700);
  for (let i = 0; i < count; i++) {
    const flake = flakes[i];
    const speed = 0.35 + flake.near * 0.9;
    flake.sway += seconds * (0.8 + flake.near);
    flake.x += ((wind + Math.sin(flake.sway) * 16) * speed * seconds) / width;
    flake.y += (58 * speed * seconds) / height;
    if (flake.y > 1.03 || flake.x > 1.06) flakes[i] = createFlake(-0.03);
    const size = 4 + flake.near * 9;
    const [x, y] = [flake.x * width - size / 2, flake.y * height - size / 2];
    pen.globalAlpha = 0.5;
    pen.drawImage(snowShade, x - 1, y - 0.5, size + 2, size + 2.5);
    pen.globalAlpha = 0.95 - flake.near * 0.2;
    pen.drawImage(snow, x, y, size, size);
  }
  pen.globalAlpha = 1;
}

// ------------------------------------------------------------ Steampunk: fog and steam

/** The picture's size, and which part shows when it is cropped. styles.css says the same. */
const CITY = { width: 1474, height: 828, focus: 0.8 };
/** The mouths of its chimneys and pipes, as shares of the picture, and how much each one puffs. */
const VENTS = [
  { x: 0.683, y: 0.238, size: 1 },
  { x: 0.697, y: 0.255, size: 0.75 },
  { x: 0.969, y: 0.62, size: 0.9 },
  { x: 0.571, y: 0.86, size: 0.6 },
  { x: 0.122, y: 0.705, size: 0.6 },
];
const PUFF_SECONDS = 6;

const fog = spot("#ffdcb8", 0);
const steam = spot("#fff0dc", 0.15);
const banks = Array.from({ length: 22 }, (_, i) => ({ x: i / 22 + between(-0.03, 0.03), y: between(0.84, 1.04), wide: between(0.16, 0.3), tall: between(0.1, 0.2), speed: between(0.006, 0.02), sway: between(0, TURN) }));
const puffs = VENTS.flatMap((vent) => Array.from({ length: 11 }, (_, i) => ({ vent, age: (i / 11) * PUFF_SECONDS, lean: between(0.6, 1.4) })));

function drawSteam(pen: CanvasRenderingContext2D, width: number, height: number, seconds: number) {
  const aspect = width / height;
  let [across, down] = [width / CITY.width, height / CITY.height];
  if (aspect < 1.3 || aspect > 2.25) across = down = Math.max(across, down);
  const [left, top] = [(width - CITY.width * across) * CITY.focus, (height - CITY.height * down) / 2];
  const scale = Math.min(across, down);
  for (const puff of puffs) {
    puff.age += seconds;
    if (puff.age > PUFF_SECONDS) Object.assign(puff, { age: puff.age - PUFF_SECONDS, lean: between(0.6, 1.4) });
    const { vent, age, lean } = puff;
    const life = age / PUFF_SECONDS;
    const size = (14 + 95 * life ** 0.8) * vent.size * scale;
    // Up quickly at first, then carried off to the right like the smoke in the picture.
    const x = left + vent.x * CITY.width * across + (life ** 1.6 * 120 * lean + Math.sin(age * 1.7 + lean * 9) * 5 * life) * vent.size * scale;
    const y = top + vent.y * CITY.height * down - life ** 0.75 * 210 * vent.size * scale;
    pen.globalAlpha = 0.62 * Math.min(1, life * 9) * (1 - life) ** 1.3;
    pen.drawImage(steam, x - size / 2, y - size / 2, size, size);
  }
  for (const bank of banks) {
    bank.x += bank.speed * seconds;
    bank.sway += seconds * 0.35;
    if (bank.x - bank.wide > 1) bank.x = -bank.wide;
    // At least as large as on a tablet, or the fog breaks into dots on a phone.
    const [wide, tall] = [bank.wide * 2 * Math.max(width, 800), bank.tall * 2 * height];
    pen.globalAlpha = 0.34 + 0.1 * Math.sin(bank.sway);
    pen.drawImage(fog, bank.x * width - wide / 2, (bank.y + Math.sin(bank.sway) * 0.008) * height - tall / 2, wide, tall);
  }
  pen.globalAlpha = 1;
}

export function startScenery() {
  startScene({ theme: "glacial", detail: 1, draw: drawSnow });
  startScene({ theme: "steampunk", detail: 0.25, draw: drawSteam });
}
