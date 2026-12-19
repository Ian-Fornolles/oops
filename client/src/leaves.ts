import { currentTheme, isAway, onThemeChange } from "./themes.ts";

/** Country's background: dry leaves blowing over the painting. They stay out of the workspace, where people read. */

const COLOURS = ["#7a2a12", "#a8431a", "#d06a1e", "#e79a35", "#5c1d22", "#c23b22"];
const LEAVES_PER_MEGAPIXEL = 30;

interface Leaf {
  x: number;
  y: number;
  /** 0.4 far away, 1 up close. Near leaves are bigger and faster. */
  near: number;
  turn: number;
  spin: number;
  /** Where it is in its flutter, which also tips it on its side. */
  sway: number;
  colour: string;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);

export function startLeaves() {
  const canvas = document.createElement("canvas");
  canvas.className = "background leaves";
  canvas.setAttribute("aria-hidden", "true");
  const pen = canvas.getContext("2d")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let leaves: Leaf[] = [];
  let frame = 0;
  let last = 0;

  const create = (x: number): Leaf => ({
    x, y: between(-0.1, 1) * innerHeight, near: between(0.4, 1), turn: between(0, 6), spin: between(-2.2, 2.2), sway: between(0, 6),
    colour: COLOURS[Math.floor(Math.random() * COLOURS.length)],
  });

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!canvas.clientWidth) return; // hidden behind the workspace
    if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    // Two slow waves that meet now and then, which makes gusts.
    const wind = 70 + 45 * Math.sin(now / 3100) + 60 * Math.max(0, Math.sin(now / 5300) * Math.sin(now / 1900));
    leaves.forEach((leaf, i) => {
      leaf.sway += seconds * 2.4;
      leaf.turn += leaf.spin * seconds * (wind / 90);
      leaf.x += wind * leaf.near * 1.5 * seconds;
      leaf.y += (Math.sin(leaf.sway) * 34 + 26 - wind * 0.12) * leaf.near * seconds;
      if (leaf.x > innerWidth + 30 || leaf.y > innerHeight + 30) leaves[i] = create(-30);
      const size = leaf.near * 11;
      pen.setTransform(1, 0, 0, 1, leaf.x, leaf.y);
      pen.rotate(leaf.turn);
      pen.scale(size, size * (0.35 + 0.65 * Math.abs(Math.cos(leaf.sway * 0.8))));
      pen.globalAlpha = 0.55 + leaf.near * 0.4;
      pen.fillStyle = leaf.colour;
      pen.beginPath();
      pen.moveTo(-1, 0);
      pen.bezierCurveTo(-0.5, -0.8, 0.5, -0.65, 1, 0);
      pen.bezierCurveTo(0.5, 0.65, -0.5, 0.8, -1, 0);
      pen.fill();
      pen.strokeStyle = "#2b100880";
      pen.lineWidth = 0.1;
      pen.beginPath();
      pen.moveTo(-1.4, 0.1);
      pen.lineTo(0.8, 0);
      pen.stroke();
    });
  };

  const update = () => {
    cancelAnimationFrame(frame);
    const isShown = currentTheme().id === "country" && !still.matches;
    canvas.classList.toggle("ready", isShown);
    if (!isShown) leaves = [];
    if (!isShown || document.hidden || isAway()) return;
    if (!leaves.length) {
      const count = Math.max(12, Math.min(60, Math.round((innerWidth * innerHeight * LEAVES_PER_MEGAPIXEL) / 1e6)));
      leaves = Array.from({ length: count }, () => create(between(0, innerWidth)));
    }
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  document.body.prepend(canvas);
  still.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  onThemeChange(update);
  update();
}
