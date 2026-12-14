/** Small synthesized sounds: a soft pop for each key, and a bell when code is saved. No audio files. */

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

export function render(audio: BaseAudioContext, sound: Sound) {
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
  // Capture, because the editor keeps some keys to itself.
  window.addEventListener("keydown", onKey, true);
}
