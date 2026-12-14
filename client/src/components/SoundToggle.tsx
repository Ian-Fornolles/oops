import { useSyncExternalStore, type ReactNode } from "react";
import { ambienceSwitch } from "../ambience.ts";
import { play, soundSwitch, type Switch } from "../sounds.ts";
import { SoundOffIcon, SoundOnIcon, WindOffIcon, WindOnIcon } from "./icons.tsx";

function Toggle({ of, name, on, off }: { of: Switch; name: string; on: ReactNode; off: ReactNode }) {
  const isOn = useSyncExternalStore(of.onChange, of.isOn);
  return (
    <button
      type="button"
      className={isOn ? "icon sound" : "icon sound off"}
      aria-pressed={isOn}
      aria-label={name}
      title={`Turn ${name.toLowerCase()} ${isOn ? "off" : "on"}`}
      onClick={() => {
        of.set(!isOn);
        if (of === soundSwitch) play("key"); // silent when just turned off
      }}
    >
      {isOn ? on : off}
    </button>
  );
}

export function SoundToggle() {
  return (
    <span className="sounds">
      <Toggle of={ambienceSwitch} name="Background sound" on={<WindOnIcon />} off={<WindOffIcon />} />
      <Toggle of={soundSwitch} name="Key sounds" on={<SoundOnIcon />} off={<SoundOffIcon />} />
    </span>
  );
}
