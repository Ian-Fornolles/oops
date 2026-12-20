import { useEffect, useState } from "react";
import waveUrl from "../assets/great-wave.webp";
import { playCue } from "../sounds.ts";
import { many, vars } from "./random.ts";

/** Height over width of the picture, which is the sea cut out of the print. */
const SHAPE = 741 / 1200;

/** Ukiyo-e's surprise: the sea of the print rises, rolls across the page and sinks again. */
export function Waves() {
  // Every other piece is mirrored, so their edges always meet.
  const [seas] = useState(() =>
    [0.66, 0.5].map((share, i) => {
      const tall = Math.min(innerHeight, 900) * share * (document.querySelector(".ide") ? 0.8 : 1);
      const wide = tall / SHAPE;
      const travel = innerWidth * (i ? 1.15 : 0.7) + wide;
      return { tall, wide: Math.ceil(wide), travel, pieces: Math.ceil((innerWidth + travel) / wide) + 1 };
    }),
  );
  // Waits for its picture, or the sea would appear out of nowhere halfway up.
  const [isReady, setIsReady] = useState(false);
  useEffect(() => {
    let isHere = true;
    const picture = new Image();
    picture.src = waveUrl;
    picture.decode().then(() => {
      if (!isHere) return;
      setIsReady(true);
      playCue("wave");
    }, () => {});
    return () => void (isHere = false);
  }, []);
  return isReady && seas.map(({ tall, wide, travel, pieces }, i) => (
    <div key={i} className={i ? "sea" : "sea far"} style={vars({ "--travel": `${travel}px`, "--tall": `${tall}px` })}>
      <div className="sea-swell">
        {many(pieces, (n) => <img key={n} src={waveUrl} alt="" style={{ width: wide, height: tall, scale: n % 2 ? "-1 1" : undefined }} />)}
      </div>
    </div>
  ));
}
