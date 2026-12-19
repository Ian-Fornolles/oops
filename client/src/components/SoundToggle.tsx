import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ambienceSwitch } from "../ambience.ts";
import { ambienceLevel, DEFAULT_LEVEL, keyLevel, play, soundSwitch, type Level, type Switch } from "../sounds.ts";
import { eggSwitch } from "./Eggs.tsx";
import { SettingsMenu } from "./SettingsMenu.tsx";
import { usePhone } from "./usePhone.ts";
import { SoundOffIcon, SoundOnIcon, SparkleIcon, SparkleOffIcon, WindOffIcon, WindOnIcon } from "./icons.tsx";

function Toggle({ isOn, name, icon, onClick }: { isOn: boolean; name: string; icon: ReactNode; onClick(): void }) {
  return (
    <button
      type="button"
      className={isOn ? "icon sound" : "icon sound off"}
      aria-pressed={isOn}
      aria-label={name}
      title={`Turn ${name.toLowerCase()} ${isOn ? "off" : "on"}`}
      onClick={onClick}
    >
      {icon}
    </button>
  );
}

interface ChannelProps {
  of: Switch;
  level: Level;
  name: string;
  on: ReactNode;
  off: ReactNode;
  /** Lets the visitor hear a new setting. */
  preview?(): void;
}

/** A mute button and a volume slider that stay in step: sliding up unmutes, and unmuting is never silent. */
function Channel({ of, level, name, on, off, preview }: ChannelProps) {
  const isSwitchedOn = useSyncExternalStore(of.onChange, of.isOn);
  const value = useSyncExternalStore(level.onChange, level.get);
  const isOn = isSwitchedOn && value > 0;
  const percent = isSwitchedOn ? Math.round(value * 100) : 0;
  return (
    <span className="channel">
      <Toggle
        isOn={isOn}
        name={name}
        icon={isOn ? on : off}
        onClick={() => {
          if (!isOn && value === 0) level.set(DEFAULT_LEVEL);
          of.set(!isOn);
          preview?.();
        }}
      />
      <input
        type="range"
        min={0}
        max={100}
        value={percent}
        aria-label={`${name} volume`}
        title={`${name} volume: ${percent}%`}
        style={{ "--level": `${percent}%` } as CSSProperties}
        onChange={(event) => {
          const next = Number(event.target.value) / 100;
          level.set(next);
          if (next > 0 && !isSwitchedOn) of.set(true);
        }}
        onPointerUp={preview}
      />
      <span className="channel-name" aria-hidden="true">{name}</span>
    </span>
  );
}

/** The sound controls at the top right of every page. Phones have them behind a button. */
export function CornerSettings() {
  if (!usePhone()) return <SoundToggle corner />;
  return <SettingsMenu corner><SoundToggle /></SettingsMenu>;
}

export function SoundToggle({ corner = false, hasSurprises = true }: { corner?: boolean; hasSurprises?: boolean }) {
  const hasEggs = useSyncExternalStore(eggSwitch.onChange, eggSwitch.isOn);
  return (
    <div className={corner ? "sounds corner" : "sounds"} role="group" aria-label="Sound and surprises">
      <Channel of={ambienceSwitch} level={ambienceLevel} name="Ambience" on={<WindOnIcon />} off={<WindOffIcon />} />
      <Channel of={soundSwitch} level={keyLevel} name="Keyboard" on={<SoundOnIcon />} off={<SoundOffIcon />} preview={() => play("key")} />
      {hasSurprises && (
        <span className="channel">
          <Toggle isOn={hasEggs} name="Surprises" icon={hasEggs ? <SparkleIcon /> : <SparkleOffIcon />} onClick={() => eggSwitch.set(!hasEggs)} />
          <span className="channel-name" aria-hidden="true">Surprises: {hasEggs ? "on" : "off"}</span>
        </span>
      )}
    </div>
  );
}
