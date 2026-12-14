import { useSyncExternalStore } from "react";
import { isMuted, onMutedChange, play, setMuted } from "../sounds.ts";
import { SoundOffIcon, SoundOnIcon } from "./icons.tsx";

export function SoundToggle() {
  const muted = useSyncExternalStore(onMutedChange, isMuted);
  const toggle = () => {
    setMuted(!muted);
    play("key"); // silent when just muted
  };
  return (
    <button type="button" className="icon sound" aria-pressed={!muted} aria-label="Sounds" title={muted ? "Turn sounds on" : "Turn sounds off"} onClick={toggle}>
      {muted ? <SoundOffIcon /> : <SoundOnIcon />}
    </button>
  );
}
