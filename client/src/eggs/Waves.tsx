import { useEffect, useRef } from "react";
import washiUrl from "../assets/washi.webp";
import { playCue } from "../sounds.ts";
import { drawSea } from "./sea.ts";

/** Frames a second: as uneven as a picture printed again and again, and light on the battery. */
const PACE = 20;

/** Ukiyo-e's surprise: a sea of ink rises, a great wave curls over the page and breaks, and it sinks again. */
export function Waves() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pen = canvas.current!.getContext("2d")!;
    const { width, height } = canvas.current!.getBoundingClientRect();
    const sharp = Math.min(devicePixelRatio, 1.5);
    pen.canvas.width = Math.round(width * sharp);
    pen.canvas.height = Math.round(height * sharp);
    // Lower where people are working, so that some of their code stays in sight.
    const size = Math.min(height * (document.querySelector(".ide") ? 0.58 : 0.68), width * 0.62);
    let paper: CanvasPattern | null = null;
    const picture = new Image();
    picture.src = washiUrl;
    picture.onload = () => (paper = pen.createPattern(picture, "repeat"));

    const begin = performance.now();
    let next = 0;
    let request = 0;
    const print = (paper: CanvasPattern) => {
      // The fibres of the paper show through the ink, but not where there is no ink.
      pen.globalCompositeOperation = "source-atop";
      pen.globalAlpha = 0.45;
      pen.fillStyle = paper;
      pen.fillRect(0, 0, width, height);
      pen.globalCompositeOperation = "source-over";
      pen.globalAlpha = 1;
    };
    const draw = (now: number) => {
      request = requestAnimationFrame(draw);
      if (now < next) return;
      const started = performance.now();
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      drawSea(pen, width, height, Math.max(0, now - begin) / 1000, size);
      if (paper) print(paper);
      // A slow computer gets fewer pictures, so that typing never has to wait for the sea.
      next = now + Math.max(1000 / PACE - 4, (performance.now() - started) * 3);
    };
    request = requestAnimationFrame(draw);
    playCue("wave");
    return () => cancelAnimationFrame(request);
  }, []);
  return <canvas ref={canvas} className="sea" />;
}
