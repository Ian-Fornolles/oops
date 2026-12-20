/**
 * Small sounds for each key, and one when code is saved. Goth's and Matrix's are synthesized; Windows XP
 * has recorded bubbles, Hello Kitty a hand stroking fur, Country gunfire from old westerns, and
 * Vaporwave low synth bass. Those of Glacial, GameBoy and Steampunk are in synths.ts. The page's shared output, with its volume controls, is here too.
 */
import bassUrl from "./assets/bass.mp3";
import bubblesUrl from "./assets/bubbles.mp3";
import furUrl from "./assets/fur.mp3";
import gunsUrl from "./assets/guns.mp3";
import { SYNTHS, type Cue } from "./synths.ts";
import { currentTheme, isAway, onThemeChange } from "./themes.ts";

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

/** A volume from 0 to 1, remembered in this browser. */
export interface Level {
  get(): number;
  set(value: number): void;
  onChange(listener: () => void): () => void;
}

export const DEFAULT_LEVEL = 0.5;

function createLevel(key: string): Level {
  const saved = Number.parseFloat(localStorage.getItem(key) ?? "");
  let level = saved >= 0 && saved <= 1 ? saved : DEFAULT_LEVEL;
  const listeners = new Set<() => void>();
  return {
    get: () => level,
    set(value) {
      level = Math.min(1, Math.max(0, value));
      localStorage.setItem(key, String(level));
      for (const listener of listeners) listener();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const ambienceLevel = createLevel("oops.ambienceVolume");
export const keyLevel = createLevel("oops.keyVolume");

// "oops.muted" is how the first version stored it.
export const isMuted = () => !soundSwitch.isOn();
export const soundSwitch = createSwitch("oops.sounds", localStorage.getItem("oops.muted") !== "1");

let context: AudioContext | null = null;
let lastKey = 0;

/** The page's one audio context. Silent until the visitor has clicked or typed; browsers insist. */
export const audioContext = () => (context ??= new AudioContext({ latencyHint: "interactive" }));

/**
 * Whether the browser allows sound yet. Until the first click or key press, even asking for it
 * logs a warning.
 */
export const maySound = () => navigator.userActivation?.hasBeenActive ?? true;

/** Full volume for each channel, which its slider then turns down. Keys sit well below the music. */
const FULL = { ambience: 1.7, keys: 1.15 };
type Channel = keyof typeof FULL;

/** Loudest the limiter lets through, in decibels below the maximum. */
const CEILING_DB = -9;
const RATIO = 20;

const outputs = new WeakMap<BaseAudioContext, Record<Channel, GainNode>>();

/** The last stop before the speakers: holds down whatever piles up, so nothing can clip. */
function createLimiter(audio: BaseAudioContext): AudioNode {
  const limiter = audio.createDynamicsCompressor();
  limiter.threshold.value = CEILING_DB;
  limiter.knee.value = 4;
  limiter.ratio.value = RATIO;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.16;
  // Browsers make a compressor's output louder to make up for it. Take that back out.
  const undo = audio.createGain();
  undo.gain.value = 10 ** ((CEILING_DB * (1 - 1 / RATIO) * 0.6) / 20);
  // Catches the first instant of a bang, before the limiter reacts. Changes nothing below 0.7.
  const safety = audio.createWaveShaper();
  safety.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1;
    const over = Math.abs(x) - 0.7;
    return over <= 0 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh(over / 0.25));
  });
  limiter.connect(undo).connect(safety).connect(audio.destination);
  return limiter;
}

/** Where a sound goes to be heard. Each channel has its own volume; both share the limiter. */
export function output(audio: BaseAudioContext, channel: Channel): AudioNode {
  let channels = outputs.get(audio);
  if (!channels) {
    const limiter = createLimiter(audio);
    const create = (name: Channel, level: Level, isOn: () => boolean, onSwitch: Switch["onChange"]) => {
      const node = audio.createGain();
      const target = () => (isOn() ? FULL[name] * level.get() : 0);
      node.gain.value = target();
      const follow = () => {
        const now = audio.currentTime;
        // Glides, because a jump would click, then settles on the exact value: true silence at 0.
        node.gain.cancelScheduledValues(now);
        node.gain.setTargetAtTime(target(), now, 0.02);
        node.gain.setValueAtTime(target(), now + 0.25);
      };
      level.onChange(follow);
      onSwitch(follow);
      node.connect(limiter);
      return node;
    };
    channels = {
      // ambience.ts fades its own switch, more slowly.
      ambience: create("ambience", ambienceLevel, () => true, () => () => {}),
      keys: create("keys", keyLevel, soundSwitch.isOn, soundSwitch.onChange),
    };
    outputs.set(audio, channels);
  }
  return channels[channel];
}

/** A tone that slides from one pitch to another while it fades. */
function tone(audio: BaseAudioContext, from: number, to: number, seconds: number, volume: number, delay = 0, type: OscillatorType = "triangle") {
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  // Overtones, and pitches above 300 Hz, so laptop and phone speakers can play it.
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain).connect(output(audio, "keys"));
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** The dry tick of the key itself. */
function tick(audio: BaseAudioContext, pitch: number, volume: number, delay = 0) {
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
  noise.connect(filter).connect(gain).connect(output(audio, "keys"));
  noise.start(audio.currentTime + delay);
}

/** Air rushing through a gap, like wind or steam. Its brightness slides from one pitch to another. */
function hiss(audio: BaseAudioContext, from: number, to: number, seconds: number, volume: number, delay = 0) {
  const start = audio.currentTime + delay;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.6;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + seconds);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + seconds * 0.15);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  noise.connect(filter).connect(gain).connect(output(audio, "keys"));
  noise.start(start);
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
  vaporwave: { url: bassUrl, volume: 0.5, slotSeconds: 0.6, speed: { key: 1, space: 0.75, enter: 0.667, delete: 1.333 } },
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
  source.connect(gain).connect(output(audio, "keys"));
  // A slot opens with 30 ms of silence, which keeps its neighbours out; skip most of it.
  source.start(audio.currentTime + delay, take * takes.slotSeconds + 0.02, takes.slotSeconds - 0.02);
}

/** A soft bell, for the saves of Windows XP and Hello Kitty. */
function bell(audio: BaseAudioContext, pitch: number, delay: number) {
  tone(audio, pitch, pitch * 0.999, 0.9, 0.16, delay);
  tone(audio, pitch * 3, pitch * 2.99, 0.3, 0.03, delay);
}

/** An old terminal: every key is a dry clack and a chirp of data. */
function renderTerminal(audio: BaseAudioContext, sound: Sound) {
  const chirp = (pitch: number, delay: number, volume = 0.24) => tone(audio, pitch, pitch * 0.92, 0.075, volume, delay, "square");
  const note = () => 880 * 2 ** ([0, 3, 5, 7, 10, 12][Math.floor(Math.random() * 6)] / 12);
  switch (sound) {
    case "key":
      tick(audio, 2400 + Math.random() * 900, 1.8);
      return chirp(note(), 0.004);
    case "space":
      tick(audio, 1500, 2);
      return chirp(440, 0.004);
    case "enter":
      // A line of code drops down the screen.
      tick(audio, 1900, 2);
      return [1760, 1318.5, 1046.5, 784, 523.3].forEach((pitch, i) => chirp(pitch, i * 0.034, 0.22 - i * 0.02));
    case "delete":
      tick(audio, 2900, 1.5);
      return [523.3, 784].forEach((pitch, i) => chirp(pitch, i * 0.03, 0.18));
    case "save":
      // A burst of data, then the line connects.
      for (let i = 0; i < 9; i++) chirp(note() * (i % 2 ? 2 : 1), i * 0.032, 0.1);
      tone(audio, 587.3, 587, 0.8, 0.24, 0.32);
      return tone(audio, 880, 879.5, 1, 0.19, 0.4);
  }
}

/** Plays one of synths.ts's sounds, if the theme has them. */
export function renderCue(audio: BaseAudioContext, cue: Cue) {
  SYNTHS[currentTheme().id]?.(
    { tone: (...how) => tone(audio, ...how), tick: (...how) => tick(audio, ...how), hiss: (...how) => hiss(audio, ...how) },
    cue,
  );
}

export function render(audio: BaseAudioContext, sound: Sound) {
  if (SYNTHS[currentTheme().id]) return renderCue(audio, sound);
  const takes = RECORDED[currentTheme().id];
  if (takes) {
    if (sound !== "save") return playTake(audio, takes, sound);
    if (currentTheme().id === "country") {
      for (let i = 0; i < 3; i++) playTake(audio, takes, i < 2 ? "key" : "enter", i * 0.17);
      return;
    }
    if (currentTheme().id === "vaporwave") {
      // Two low notes, then a glassy chord, like an old computer starting up.
      playTake(audio, takes, "key");
      playTake(audio, takes, "enter", 0.16);
      return [440, 554.37, 659.25, 830.61].forEach((pitch, i) => bell(audio, pitch, 0.1 + i * 0.07));
    }
    const bubbly = currentTheme().id === "xp";
    for (let i = 0; i < (bubbly ? 4 : 1); i++) playTake(audio, takes, bubbly ? "delete" : "enter", i * 0.07, 0.7);
    // Windows XP gets a rising open chord, Hello Kitty two notes like a music box.
    return (bubbly ? [523.25, 783.99, 1174.66] : [1318.51, 1760]).forEach((pitch, i) => bell(audio, pitch, 0.06 + i * 0.1));
  }
  if (currentTheme().id === "matrix") return renderTerminal(audio, sound);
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

function playWith(draw: (audio: AudioContext) => void) {
  if (isMuted() || keyLevel.get() === 0 || !maySound()) return;
  try {
    const audio = audioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
    draw(audio);
  } catch {
    // No sound device. The site works the same without it.
  }
}

export const play = (sound: Sound) => playWith((audio) => render(audio, sound));
/** Sounds that only the themes of synths.ts have. Silent in the others. */
export const playCue = (cue: Cue) => playWith((audio) => renderCue(audio, cue));

/** The themes of synths.ts also have sounds for buttons. Run and Clear are known by their place on the page, so the workspace need not know. */
function onClick(event: MouseEvent) {
  const button = event.target instanceof Element ? event.target.closest("button") : null;
  if (!button || isAway() || !SYNTHS[currentTheme().id] || button.matches(".save, .egg button")) return; // these have their own
  playCue(button.matches(".run") ? "run" : button.matches(".console > header > .link") ? "clear" : "press");
}

const MODIFIERS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock", "Fn", "Dead"]);
const SPECIAL: Record<string, Sound> = { " ": "space", Enter: "enter", Backspace: "delete", Delete: "delete" };

export function startKeySounds() {
  const onKey = (event: KeyboardEvent) => {
    const now = performance.now();
    if (isAway() || MODIFIERS.has(event.key) || now - lastKey < MIN_GAP_MS) return;
    lastKey = now;
    const runs = event.ctrlKey && (event.key === "F11" || event.key === "Enter") && SYNTHS[currentTheme().id] && document.querySelector("button.run:enabled");
    if (runs) return playCue("run");
    play(SPECIAL[event.key] ?? "key");
  };
  loadKeySounds();
  onThemeChange(() => loadKeySounds());
  soundSwitch.onChange(() => loadKeySounds());
  // Capture, because the editor keeps some keys to itself.
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("click", onClick, true);
}
