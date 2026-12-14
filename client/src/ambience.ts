/**
 * The site's background sound, made in the browser from noise and oscillators: wind and
 * rustling leaves everywhere, and throat singing over them on the menu pages.
 */
import { audioContext, createSwitch, isMuted, LOUDNESS, output } from "./sounds.ts";

// People who had already turned sounds off do not get surprised by wind.
export const ambienceSwitch = createSwitch("oops.ambience", !isMuted());

type Scene = "menu" | "workspace";

/** Adds a slow wave to a parameter. */
function sway(audio: BaseAudioContext, hz: number, depth: number, ...params: AudioParam[]) {
  const wave = audio.createOscillator();
  wave.frequency.value = hz;
  const amount = audio.createGain();
  amount.gain.value = depth;
  wave.connect(amount);
  for (const param of params) amount.connect(param);
  wave.start();
}

function filter(audio: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7) {
  const node = audio.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

function gain(audio: BaseAudioContext, value: number) {
  const node = audio.createGain();
  node.gain.value = value;
  return node;
}

/** A looping stereo sound; `fill` writes one channel. */
function loop(audio: BaseAudioContext, seconds: number, fill: (samples: Float32Array) => void) {
  const buffer = audio.createBuffer(2, Math.floor(audio.sampleRate * seconds), audio.sampleRate);
  fill(buffer.getChannelData(0));
  fill(buffer.getChannelData(1));
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

export function startWind(audio: BaseAudioContext, to: AudioNode) {
  const air = loop(audio, 7, (samples) => {
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  });
  // One gust moves the wind and the leaves together. The speeds never line up, so it does not sound looped.
  const gust = gain(audio, 0.62);
  const rustle = gain(audio, 0.55);
  sway(audio, 0.053, 0.16, gust.gain, rustle.gain);
  sway(audio, 0.131, 0.12, gust.gain, rustle.gain);

  const rush = filter(audio, "bandpass", 420, 0.6);
  sway(audio, 0.071, 130, rush.frequency);
  air.connect(rush).connect(gain(audio, 0.75)).connect(gust);

  // The moan and the thin whistle of wind around something solid.
  const moan = filter(audio, "bandpass", 560, 7);
  sway(audio, 0.083, 170, moan.frequency);
  sway(audio, 0.21, 60, moan.frequency);
  air.connect(moan).connect(gain(audio, 1.3)).connect(gust);
  const whistle = filter(audio, "bandpass", 1250, 18);
  sway(audio, 0.061, 260, whistle.frequency);
  air.connect(whistle).connect(gain(audio, 0.5)).connect(gust);
  gust.connect(to);

  // Leaves: hundreds of tiny dry scrapes, bunched together the way a branch moves.
  const leaves = loop(audio, 13, (samples) => {
    const rate = audio.sampleRate;
    for (let branch = 0; branch < 24; branch++) {
      const middle = Math.random() * samples.length;
      const spread = rate * (0.1 + Math.random() * 0.5);
      for (let leaf = 0; leaf < 60; leaf++) {
        const start = Math.floor(middle + (Math.random() + Math.random() - 1) * spread);
        const length = Math.floor(rate * (0.004 + Math.random() * 0.03));
        const volume = 0.1 + Math.random() ** 3 * 0.9;
        for (let i = 0; i < length; i++) {
          // Wraps around, so the loop has no seam.
          samples[(start + i + samples.length) % samples.length] += (Math.random() * 2 - 1) * volume * (1 - i / length) ** 2;
        }
      }
    }
  });
  leaves.connect(filter(audio, "highpass", 1700)).connect(filter(audio, "lowpass", 8500)).connect(rustle);
  air.connect(filter(audio, "bandpass", 5200, 0.8)).connect(gain(audio, 0.05)).connect(rustle);
  rustle.connect(to);
}

const ROOT = 116.5; // the drone, a low B flat
export const PHRASE_SECONDS = 11;
/** Mouth shapes as resonances in Hz: oo, oh, ah, eu. */
const VOWELS = [[320, 720], [460, 860], [660, 1120], [400, 1420]];
/** Whistled melodies. Each number is the harmonic of the drone that the singer brings out. */
const MELODIES = [
  [8, 9, 10, 12, 10, 9, 8],
  [12, 10, 9, 10, 8, 6, 8],
  [6, 8, 9, 8, 10, 9, 8],
  [10, 12, 13, 12, 10, 8, 9],
];

/** The space the singers stand in. Everything sung goes through this. */
export function createHall(audio: BaseAudioContext, to: AudioNode): AudioNode {
  const entrance = gain(audio, 1);
  const echo = audio.createConvolver();
  const response = audio.createBuffer(2, Math.floor(audio.sampleRate * 3.2), audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = response.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 4;
  }
  echo.buffer = response;
  entrance.connect(gain(audio, 0.8)).connect(to);
  entrance.connect(echo).connect(gain(audio, 0.5)).connect(to);
  return entrance;
}

/** One breath of throat singing: a growling drone, slow vowels, and a whistled overtone melody above it. */
export function singPhrase(audio: BaseAudioContext, to: AudioNode, start: number, index: number) {
  const end = start + PHRASE_SECONDS;
  const breath = gain(audio, 0);
  breath.gain.setValueAtTime(0, start);
  breath.gain.linearRampToValueAtTime(1, start + 1.1);
  breath.gain.setValueAtTime(1, end - 2);
  breath.gain.linearRampToValueAtTime(0, end);
  breath.connect(to);

  const throat = gain(audio, 1);
  // The same note from three throats, and one an octave lower for the growl.
  for (const [ratio, cents, volume] of [[1, 0, 0.3], [1, 7, 0.2], [1, -9, 0.18], [0.5, 3, 0.26]]) {
    const voice = audio.createOscillator();
    voice.type = "sawtooth";
    voice.detune.value = cents;
    voice.frequency.setValueAtTime(ROOT * ratio * 0.93, start);
    voice.frequency.exponentialRampToValueAtTime(ROOT * ratio, start + 0.7);
    voice.frequency.setValueAtTime(ROOT * ratio, end - 1.2);
    voice.frequency.exponentialRampToValueAtTime(ROOT * ratio * 0.95, end);
    const vibrato = audio.createOscillator();
    vibrato.frequency.value = 4.6 + Math.random();
    const wobble = gain(audio, 9);
    vibrato.connect(wobble).connect(voice.detune);
    voice.connect(gain(audio, volume)).connect(throat);
    for (const node of [voice, vibrato]) {
      node.start(start);
      node.stop(end);
    }
  }

  // The hum: closed lips let only the low part through.
  throat.connect(filter(audio, "lowpass", 380, 1.2)).connect(gain(audio, 0.5)).connect(breath);
  const low = filter(audio, "bandpass", VOWELS[0][0], 5);
  const high = filter(audio, "bandpass", VOWELS[0][1], 8);
  throat.connect(low).connect(gain(audio, 1.1)).connect(breath);
  throat.connect(high).connect(gain(audio, 0.9)).connect(breath);
  throat.connect(filter(audio, "bandpass", 2500, 6)).connect(gain(audio, 0.25)).connect(breath);

  const melody = MELODIES[index % MELODIES.length];
  const noteSeconds = (PHRASE_SECONDS - 3.6) / melody.length;
  const whistle = filter(audio, "bandpass", ROOT * melody[0], 38);
  const whistleVolume = gain(audio, 0);
  whistleVolume.gain.setValueAtTime(0, start + 1.4);
  whistleVolume.gain.linearRampToValueAtTime(8, start + 2.2);
  throat.connect(whistle).connect(whistleVolume).connect(breath);
  melody.forEach((harmonic, i) => {
    const at = start + 1.8 + i * noteSeconds;
    whistle.frequency.setTargetAtTime(ROOT * harmonic, at, 0.05);
    const [f1, f2] = VOWELS[(i + index) % VOWELS.length];
    low.frequency.setTargetAtTime(f1, at, 0.35);
    high.frequency.setTargetAtTime(f2, at, 0.35);
  });
}

// --------------------------------------------------------------- playing it

/** On the menu the wind steps back, so the singing is in front. */
export const VOLUME: Record<Scene, { wind: number; chant: number }> = {
  menu: { wind: 0.48, chant: 1.35 },
  workspace: { wind: 1.5, chant: 0 },
};

interface Player {
  audio: AudioContext;
  master: GainNode;
  wind: GainNode;
  chant: GainNode;
  hall: AudioNode;
}

let scene: Scene = "menu";
let player: Player | null = null;
let nextPhrase = 0;
let phrases = 0;

const wanted = () => ambienceSwitch.isOn() && !document.hidden;

function build(audio: AudioContext): Player {
  const master = gain(audio, 0);
  // The shared output multiplies by LOUDNESS, which suits clicks; this keeps its own level.
  master.connect(gain(audio, 1 / LOUDNESS)).connect(output(audio));
  const wind = gain(audio, VOLUME[scene].wind);
  wind.connect(master);
  startWind(audio, wind);
  const chant = gain(audio, 0);
  chant.connect(master);
  return { audio, master, wind, chant, hall: createHall(audio, chant) };
}

function update() {
  try {
    if (!player) {
      if (!wanted()) return;
      const audio = audioContext();
      // Browsers stay silent until the visitor clicks or types; startAmbience tries again then.
      if (audio.state !== "running") return;
      player = build(audio);
    }
    const { audio, master, wind, chant, hall } = player;
    const now = audio.currentTime;
    master.gain.setTargetAtTime(wanted() ? 1 : 0, now, wanted() ? 0.9 : 0.2);
    wind.gain.setTargetAtTime(VOLUME[scene].wind, now, 1);
    chant.gain.setTargetAtTime(VOLUME[scene].chant, now, 0.7);
    if (scene === "menu" && wanted() && nextPhrase < now + 2) {
      nextPhrase = Math.max(nextPhrase, now + 0.3);
      singPhrase(audio, hall, nextPhrase, phrases++);
      nextPhrase += PHRASE_SECONDS - 0.8; // the next breath starts as this one fades
    }
  } catch {
    // No sound device. The site works the same without it.
  }
}

/** Says which page is showing: menus have the chant, the editor only wind and leaves. */
export function setScene(next: Scene) {
  scene = next;
  update();
}

export function startAmbience() {
  const wake = () => {
    if (!wanted()) return;
    try {
      const audio = audioContext();
      if (audio.state === "running") update();
      else void audio.resume().then(update, () => {});
    } catch {
      // As above.
    }
  };
  for (const event of ["pointerdown", "keydown", "touchend"]) window.addEventListener(event, wake, true);
  ambienceSwitch.onChange(() => {
    wake();
    update();
  });
  document.addEventListener("visibilitychange", update);
  setInterval(update, 1000);
  wake(); // works at once where the browser already trusts the site
}
