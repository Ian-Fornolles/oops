import { useState, type ReactNode } from "react";
import { between, many, vars } from "./random.ts";

const PINK = ["#ff6fa5", "#ff9dc0", "#e8386d", "#ffb9d2"];
const HEART = <path d="M16 28C5 19 1 14 1 8.500a7.500 7.500 0 0 1 15-2.500 7.500 7.500 0 0 1 15 2.500C31 14 27 19 16 28Z" />;

/** Hello Kitty's sweets, each in a 32 by 32 box with a white edge like a sticker. */
const SWEETS: ReactNode[] = [
  // A wrapped sweet
  <>
    <path fill="#ffd0e0" d="m10 16-8-7c-1 4 0 5 1 7-1 2-2 4-1 8l8-8Zm12 0 8-7c1 4 0 5-1 7 1 2 2 4 1 8l-8-8Z" />
    <circle cx="16" cy="16" r="8" fill="#ff5d92" />
    <path fill="#fff" d="M16 8c3 2 4 5 3 8s0 6 2 7.200A8 8 0 0 0 23.500 13 8 8 0 0 0 16 8Zm-5 2c2 2 2 4 1 7s-.5 4 .5 6A8 8 0 0 1 11 10Z" />
  </>,
  // A lollipop
  <>
    <path stroke="#fff" strokeWidth="4.500" d="m17 17 8 13" /><path stroke="#f2a0bd" strokeWidth="2" d="m17 17 8 13" />
    <circle cx="13" cy="12" r="10" fill="#ffb3cf" />
    <path fill="none" stroke="#e8386d" strokeWidth="2.800" d="M13 12c0-2 3-2 3 .5 0 3.500-6.500 3.500-6.500-1 0-5.500 10-6 10 1 0 8-13.500 8-13.500-1" />
  </>,
  // A candy cane
  <>
    <path fill="none" stroke="#e8386d" strokeWidth="6" strokeLinecap="butt" d="M11 30V11a6 6 0 0 1 12 0v3" />
    <path fill="none" stroke="#fff5f8" strokeWidth="5" strokeLinecap="butt" strokeDasharray="4 4" d="M11 30V11a6 6 0 0 1 12 0v3" />
  </>,
  // A doughnut
  <>
    <circle cx="16" cy="16" r="13" fill="#e7b074" />
    <path fill="#ff8fb8" d="M16 4.500c7 0 11.500 5 11.500 11 0 3-2 3-3 5s-3 1.500-4.500 3-3.500.5-5 1-3-1.500-5-2-1.500-3-3.500-4-2-2-2-3c0-6 4.500-11 11.500-11Z" />
    <circle cx="16" cy="15.500" r="4" fill="#fff5f8" stroke="#e7b074" strokeWidth="1.500" />
    <path stroke="#fff" strokeWidth="1.600" d="m9 10 1.500 1.500M20 8l1.500-1M23 14v2M8 17l2-.5M13 22l1.500-1" /><path stroke="#7cc4e8" strokeWidth="1.600" d="m13 7.500 1.500 1M22 20l1-1.500M18.500 22.500h2M8 13.500h1.500" />
  </>,
  // A cupcake
  <>
    <path fill="#8fd0e8" d="m6 18 3 12h14l3-12Z" /><path stroke="#fff" strokeWidth="1.500" d="m11 19 1 10M16 19v10M21 19l-1 10" />
    <path fill="#ffa5c6" d="M5 19c-3-4 1-7 3-7 0-5 4-5 5-5 1-3 6-3 6 1 4 0 5 3 5 5 3 0 5 4 3 6-5 2-17 2-22 0Z" />
    <circle cx="16" cy="5" r="3.200" fill="#e8386d" />
  </>,
  // A macaron
  <>
    <path fill="#c9a6f0" d="M4 14C4 7 10 5 16 5s12 2 12 9c-4 2-20 2-24 0ZM4 19c4-2 20-2 24 0 0 6-6 8-12 8S4 25 4 19Z" />
    <path stroke="#fff5f8" strokeWidth="4" d="M6 16.500h20" /><path stroke="#b183e0" strokeWidth="1.500" strokeDasharray="1.500 2" d="M4.500 14.500h23M4.500 18.500h23" />
  </>,
  // A gummy bear
  <path fill="#7fd6a0" d="M10 9C6 8 7 3 10 4c1-1 11-1 12 0 3-1 4 4 0 5 1 2 0 4-1 5 4 0 6 4 3 5l-2 1c1 2 1 3 1 4 3 1 3 5 0 5h-4c-1 0-2-1-3-1s-2 1-3 1H9c-3 0-3-4 0-5 0-1 0-2 1-4l-2-1c-3-1-1-5 3-5-1-1-2-3-1-5Z" />,
  // A strawberry
  <>
    <path fill="#ee3d63" d="M16 30C9 26 4 18 5 12c4-4 18-4 22 0 1 6-4 14-11 18Z" />
    <path fill="#5fae62" d="M16 10c-3 3-5 2-8 2 1-3 3-4 5-4l1-4h4l1 4c2 0 4 1 5 4-3 0-5 1-8-2Z" />
    <path stroke="#ffe3a6" strokeWidth="1.500" d="M10 16v1M16 15v1M22 16v1M13 20v1M19 20v1M16 24v1" />
  </>,
];

/** Hearts and sweets, raining. */
export function Sweets() {
  const [drops] = useState(() =>
    many(36, (i) => ({
      picture: i % 2 ? <g fill={PINK[i % 4]}>{HEART}</g> : SWEETS[(i / 2) % SWEETS.length],
      style: vars({
        "--x": `${((i * 17) % 36 + Math.random()) * (100 / 36)}vw`,
        "--size": `${i % 2 ? between(13, 26) : between(26, 40)}px`,
        "--fall": `${between(8, 12)}s`,
        "--wait": `${between(0, 6)}s`,
        "--sway": `${between(-50, 50)}px`,
        "--turn": `${between(10, 40)}deg`,
      }),
    })),
  );
  return drops.map(({ picture, style }, i) => <svg key={i} className="sweet" style={style} viewBox="-1 -1 34 34" fill="none">{picture}</svg>);
}
