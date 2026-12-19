/**
 * Small sounds for each key, and one when code is saved. Goth's are synthesized; Windows XP
 * has recorded bubbles, Hello Kitty a hand stroking fur, and Country gunfire from old westerns.
 */
import bubblesUrl from "./assets/bubbles.mp3";
import furUrl from "./assets/fur.mp3";
import gunsUrl from "./assets/guns.mp3";
import { currentTheme, onThemeChange } from "./themes.ts";

export type Sound = "key" | "space" | "enter" | "delete" | "save";

const MIN_GAP_MS = 35; // a held key repeats faster than is pleasant

export interface Switch {
  isOn(): boolean;
  set(on: boolean): void;
  onChange(listener: () => void): () => void;
}

/** An on/off setting remembered in this browser. */
export function createSwitch(key: string, initially: boolean): Switch {
  const saved = localStorage.getItem(key);
  let on = saved === null ? initially : saved === "1";
  const listeners = new Set<() => void>();
  return {
    isOn: () => on,
    set(value) {
      on = value;
      localStorage.setItem(key, value ? "1" : "0");
      for (const listener of listeners) listener();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

// "oops.muted" is how the first version stored it.
export const isMuted = () => !soundSwitch.isOn();
export const soundSwitch = createSwitch("oops.sounds", localStorage.getItem("oops.muted") !== "1");

let context: AudioContext | null = null;
let lastKey = 0;

/** The page's one audio context. Silent until the visitor has clicked or typed; browsers insist. */
export const audioContext = () => (context ??= new AudioContext({ latencyHint: "interactive" }));

export const LOUDNESS = 3;
const outputs = new WeakMap<BaseAudioContext, AudioNode>();

/** Boosts everything close to full volume, and rounds off peaks so fast typing cannot crackle. */
export function output(audio: BaseAudioContext): AudioNode {
  let shaper = outputs.get(audio) as WaveShaperNode | undefined;
  if (!shaper) {
    shaper = audio.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * LOUDNESS));
    shaper.connect(audio.destination);
    outputs.set(audio, shaper);
  }
  return shaper;
}

/** A tone that slides from one pitch to another while it fades. */
function tone(audio: BaseAudioContext, from: number, to: number, seconds: number, volume: number, delay = 0) {
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  // Overtones, and pitches above 300 Hz, so laptop and phone speakers can play it.
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain).connect(output(audio));
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** The dry tick of the key itself. */
function tick(audio: BaseAudioContext, pitch: number, volume: number) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.02), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  const gain = audio.createGain();
  gain.gain.value = volume;
  noise.connect(filter).connect(gain).connect(output(audio));
  noise.start();
}

/** Each recording holds this many short sounds, one after another in slots of equal length. */
const TAKES = 12;
interface Takes {
  url: string;
  volume: number;
  slotSeconds: number;
  /** Playback speeds, so that each kind of key sounds a little different. */
  speed: Record<Exclude<Sound, "save">, number>;
  recording?: Promise<AudioBuffer | null>;
  ready?: AudioBuffer | null;
}
const RECORDED: Partial<Record<string, Takes>> = {
  xp: { url: bubblesUrl, volume: 0.48, slotSeconds: 0.25, speed: { key: 1.15, space: 0.8, enter: 0.65, delete: 1.5 } },
  kitty: { url: furUrl, volume: 0.38, slotSeconds: 0.25, speed: { key: 1, space: 0.8, enter: 0.65, delete: 1.2 } },
  country: { url: gunsUrl, volume: 0.45, slotSeconds: 0.9, speed: { key: 1, space: 0.85, enter: 0.7, delete: 1.25 } },
};

/** Gets the theme's recording ready, so the first key press already has its sound. */
export function loadKeySounds(takes = RECORDED[currentTheme().id]) {
  if (!takes || isMuted()) return;
  takes.recording ??= fetch(takes.url)
    .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
    // An offline context may decode before the visitor's first click; a real one would log a warning.
    .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
    .then((buffer) => (takes.ready = buffer))
    .catch(() => {
      takes.recording = undefined; // the next key press tries again
      return null;
    });
}

let lastTake = -1;

function playTake(audio: BaseAudioContext, takes: Takes, kind: Exclude<Sound, "save">, delay = 0, volume = 1) {
  if (!takes.ready) return loadKeySounds(takes);
  let take = Math.floor(Math.random() * (TAKES - 1));
  if (take >= lastTake) take++; // never the same one twice in a row
  lastTake = take;
  const source = audio.createBufferSource();
  source.buffer = takes.ready;
  source.playbackRate.value = takes.speed[kind] * (0.94 + Math.random() * 0.12);
  const gain = audio.createGain();
  gain.gain.value = takes.volume * volume;
  source.connect(gain).connect(output(audio));
  // A slot opens with 30 ms of silence, which keeps its neighbours out; skip most of it.
  source.start(audio.currentTime + delay, take * takes.slotSeconds + 0.02, takes.slotSeconds - 0.02);
}

/** A soft bell, for the saves of Windows XP and Hello Kitty. */
function bell(audio: BaseAudioContext, pitch: number, delay: number) {
  tone(audio, pitch, pitch * 0.999, 0.9, 0.16, delay);
  tone(audio, pitch * 3, pitch * 2.99, 0.3, 0.03, delay);
}

export function render(audio: BaseAudioContext, sound: Sound) {
  const takes = RECORDED[currentTheme().id];
  if (takes) {
    if (sound !== "save") return playTake(audio, takes, sound);
    if (currentTheme().id === "country") {
      for (let i = 0; i < 3; i++) playTake(audio, takes, i < 2 ? "key" : "enter", i * 0.17);
      return;
    }
    const bubbly = currentTheme().id === "xp";
    for (let i = 0; i < (bubbly ? 4 : 1); i++) playTake(audio, takes, bubbly ? "delete" : "enter", i * 0.07, 0.7);
    // Windows XP gets a rising open chord, Hello Kitty two notes like a music box.
    return (bubbly ? [523.25, 783.99, 1174.66] : [1318.51, 1760]).forEach((pitch, i) => bell(audio, pitch, 0.06 + i * 0.1));
  }
  const vary = 0.9 + Math.random() * 0.2; // never quite the same twice, like real keys
  switch (sound) {
    case "key":
      tone(audio, 1150 * vary, 520, 0.13, 0.4);
      return tick(audio, 3200 * vary, 0.9);
    case "space":
      tone(audio, 760 * vary, 360, 0.16, 0.45);
      return tick(audio, 2200, 0.8);
    case "enter":
      tone(audio, 880 * vary, 330, 0.22, 0.45);
      return tick(audio, 2600, 1);
    case "delete":
      tone(audio, 520 * vary, 980, 0.13, 0.35);
      return tick(audio, 2800, 0.7);
    case "save":
      tone(audio, 880, 876, 0.9, 0.25);
      tone(audio, 2216, 2208, 0.5, 0.07);
      return tone(audio, 1046.5, 1042, 1.1, 0.22, 0.12);
  }
}

export function play(sound: Sound) {
  if (isMuted()) return;
  try {
    const audio = audioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
    render(audio, sound);
  } catch {
    // No sound device. The site works the same without it.
  }
}

const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Fn", "Dead"]);
const SPECIAL: Record<string, Sound> = { " ": "space", Enter: "enter", Backspace: "delete", Delete: "delete" };

export function startKeySounds() {
  const onKey = (event: KeyboardEvent) => {
    const now = performance.now();
    if (MODIFIERS.has(event.key) || now - lastKey < MIN_GAP_MS) return;
    lastKey = now;
    play(SPECIAL[event.key] ?? "key");
  };
  loadKeySounds();
  onThemeChange(() => loadKeySounds());
  soundSwitch.onChange(() => loadKeySounds());
  // Capture, because the editor keeps some keys to itself.
  window.addEventListener("keydown", onKey, true);
}
