/** Small synthesized sounds: a soft pop for each key, and a bell when code is saved. No audio files. */

export type Sound = "key" | "space" | "enter" | "delete" | "save";

const MUTED = "oops.muted";
const MIN_GAP_MS = 35; // a held key repeats faster than is pleasant

let muted = localStorage.getItem(MUTED) === "1";
let context: AudioContext | null = null;
let lastKey = 0;
const listeners = new Set<() => void>();

export const isMuted = () => muted;
export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem(MUTED, value ? "1" : "0");
  for (const listener of listeners) listener();
}
export function onMutedChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** A tone that slides from one pitch to another while it fades. */
function tone(audio: BaseAudioContext, from: number, to: number, seconds: number, volume: number, delay = 0) {
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

/** The dry tick of the key itself. */
function tick(audio: BaseAudioContext, pitch: number, volume: number) {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.015), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = pitch;
  const gain = audio.createGain();
  gain.gain.value = volume;
  noise.connect(filter).connect(gain).connect(audio.destination);
  noise.start();
}

export function render(audio: BaseAudioContext, sound: Sound) {
  const vary = 0.9 + Math.random() * 0.2; // never quite the same twice, like real keys
  switch (sound) {
    case "key":
      tone(audio, 460 * vary, 170, 0.06, 0.09);
      return tick(audio, 2600 * vary, 0.16);
    case "space":
      tone(audio, 260 * vary, 110, 0.08, 0.12);
      return tick(audio, 1500, 0.14);
    case "enter":
      tone(audio, 300 * vary, 90, 0.12, 0.14);
      return tick(audio, 1800, 0.2);
    case "delete":
      tone(audio, 200 * vary, 340, 0.06, 0.08);
      return tick(audio, 2000, 0.12);
    case "save":
      tone(audio, 440, 438, 0.9, 0.07);
      tone(audio, 1108, 1104, 0.5, 0.02);
      return tone(audio, 523.25, 521, 1.1, 0.06, 0.12);
  }
}

export function play(sound: Sound) {
  if (muted) return;
  try {
    // Made on first use: browsers only allow sound after the visitor has pressed something.
    context ??= new AudioContext({ latencyHint: "interactive" });
    if (context.state !== "running") void context.resume().catch(() => {});
    render(context, sound);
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
