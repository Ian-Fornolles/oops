/**
 * The site's background sound: a recording of wind in cottonwood trees everywhere, and
 * throat singing over it on the menu pages, made in the browser from oscillators.
 */
import windUrl from "./assets/wind.mp3";
import { audioContext, createSwitch, isMuted, LOUDNESS, output } from "./sounds.ts";

// People who had already turned sounds off do not get surprised by wind.
export const ambienceSwitch = createSwitch("oops.ambience", !isMuted());

type Scene = "menu" | "workspace";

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

// The recording repeats every 104 seconds and runs a little longer than that, so the loop can
// turn inside it, away from the silence that MP3 adds at both ends.
const WIND_PERIOD = 104;
const LOOP_START = 0.5;
/** Played slower than recorded: the wind gets deeper, and its gusts longer and calmer. */
const WIND_SPEED = 0.7;

export async function loadWind(audio: BaseAudioContext): Promise<AudioBuffer> {
  const response = await fetch(windUrl);
  if (!response.ok) throw new Error(`The wind recording did not load (${response.status})`);
  return audio.decodeAudioData(await response.arrayBuffer());
}

/** Plays the recording for ever, starting at `from` seconds into it. */
export function startWind(audio: BaseAudioContext, to: AudioNode, recording: AudioBuffer, from: number) {
  const source = audio.createBufferSource();
  source.buffer = recording;
  source.playbackRate.value = WIND_SPEED;
  source.loop = true;
  source.loopStart = LOOP_START;
  source.loopEnd = LOOP_START + WIND_PERIOD;
  const fade = gain(audio, 0);
  fade.gain.setValueAtTime(0, audio.currentTime);
  fade.gain.linearRampToValueAtTime(1, audio.currentTime + 4);
  // Takes the edge off the leaves and fills out the low end. Much deeper than this, and laptop speakers lose it.
  const body = filter(audio, "lowshelf", 350);
  body.gain.value = 3;
  source.connect(filter(audio, "lowpass", 1300, 0.5)).connect(body).connect(fade).connect(to);
  source.start(0, LOOP_START + (from % WIND_PERIOD));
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
  menu: { wind: 0.72, chant: 1.35 },
  workspace: { wind: 1.2, chant: 0 },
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

const RETRY_MS = 30_000;

const wanted = () => ambienceSwitch.isOn() && !document.hidden;

function build(audio: AudioContext): Player {
  const master = gain(audio, 0);
  // The shared output multiplies by LOUDNESS, which suits clicks; this keeps its own level.
  master.connect(gain(audio, 1 / LOUDNESS)).connect(output(audio));
  const wind = gain(audio, VOLUME[scene].wind);
  wind.connect(master);
  addWind(audio, wind);
  const chant = gain(audio, 0);
  chant.connect(master);
  return { audio, master, wind, chant, hall: createHall(audio, chant) };
}

/** Fetched only once sound is really playing, so people who keep it off never download it. */
function addWind(audio: AudioContext, to: AudioNode) {
  loadWind(audio).then(
    // Somewhere different each time, so a visit does not always open the same way.
    (recording) => startWind(audio, to, recording, Math.random() * WIND_PERIOD),
    () => void setTimeout(() => addWind(audio, to), RETRY_MS),
  );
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

/** Says which page is showing: menus have the chant, the editor only wind. */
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
