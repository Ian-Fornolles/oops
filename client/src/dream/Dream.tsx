import { useEffect, useRef, useState } from "react";
import { SettingsMenu } from "../components/SettingsMenu.tsx";
import { SoundToggle } from "../components/SoundToggle.tsx";
import { overPage } from "../places/overlay.ts";
import { Stick } from "../places/Stick.tsx";
import { DreamGame } from "./dreamGame.ts";
import "../whiteNoise/whiteNoise.css";
import "./dream.css";

const isTouch = matchMedia("(pointer: coarse)").matches;
const LEAVE_MS = 700;

/** Where Vaporwave's statue leads. The statue there leads back. */
export default function Dream({ onLeave }: { onLeave(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<DreamGame | null>(null);
  const [isNear, setIsNear] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [showHelp, setShowHelp] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let playing: DreamGame;
    try {
      playing = new DreamGame(canvas.current!, { onNear: setIsNear, onStatue: () => setIsLeaving(true) });
    } catch (err) {
      console.error(err);
      return setFailed(true); // no WebGL
    }
    game.current = playing;
    playing.look();
    const help = setTimeout(() => setShowHelp(false), 14_000);
    return () => {
      clearTimeout(help);
      playing.dispose();
    };
  }, []);
  useEffect(() => {
    if (!isLeaving) return;
    if (game.current) game.current.paused = true;
    if (document.pointerLockElement) document.exitPointerLock();
    const timer = setTimeout(onLeave, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [isLeaving, onLeave]);

  const leave = () => setIsLeaving(true);
  return overPage(
    <main className={isLeaving ? "wn dream leaving" : "wn dream"}>
      <canvas ref={canvas} className="wn-world" aria-label="A marble statue on a neon grid, under a striped sun" />
      {failed && <p className="wn-note wn-middle">This browser cannot draw 3D, which this place needs. <button type="button" onClick={leave}>Go back</button></p>}
      <i className="dream-tape" />
      {!failed && (
        <>
          {!isTouch && <i className="wn-aim" />}
          <div className="wn-notes" role="status">
            {showHelp && <p className="wn-note">{isTouch ? "Stick to walk · drag anywhere else to look around" : "WASD to walk · mouse to look · Shift to run · Esc frees the mouse"}</p>}
            {showHelp && <p className="wn-note">{isTouch ? "Tap" : "Click"} the statue to go back</p>}
          </div>
          {isNear && <button type="button" className="wn-use" onClick={leave}>{isTouch ? "Touch the statue" : "E or click: touch the statue"}</button>}
          {isTouch && <Stick onMove={(x, z) => void (game.current && (game.current.stick = { x, z }))} />}
          <SettingsMenu corner>
            <SoundToggle hasSurprises={false} />
            <button type="button" onClick={leave}>Go back</button>
          </SettingsMenu>
        </>
      )}
    </main>,
  );
}
