/**
 * The site's background sound, one per theme. Windows XP has bright early-2000s synths over a
 * summer meadow, Hello Kitty jazz piano in a café, Country folk songs of the Oregon Trail over
 * prairie crickets, Vaporwave a slowed-down tune in an empty mall, Matrix dark electronics with code trickling through them, Glacial wind and glass, GameBoy a chiptune, Steampunk a music box in a workshop, Ukiyo-e a koto in a garden with a stream, Blueprint a quiet drawing office at night (these five are written in music.ts), and Goth wind in cottonwood trees, with throat singing over it on the menu
 * pages, made in the browser from oscillators. The hidden White Noise theme has only a faint hum.
 */
import countryUrl from "./assets/country-music.mp3";
import kittyUrl from "./assets/kitty-music.mp3";
import matrixUrl from "./assets/matrix-music.mp3";
import vaporwaveUrl from "./assets/vaporwave-music.mp3";
import windUrl from "./assets/wind.mp3";
import xpUrl from "./assets/xp-music.mp3";
import { PIECES } from "./music.ts";
import { ambienceLevel, audioContext, createSwitch, isMuted, maySound, output } from "./sounds.ts";
import { currentTheme, isHiddenTheme, onThemeChange, type ThemeId } from "./themes.ts";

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

/** Seconds after which each recording repeats. All run a little longer, so the loop can turn inside them, away from the silence that MP3 adds at both ends. */
const RECORDINGS: Record<ThemeId, { period: number } & ({ url: string } | { record(): Promise<AudioBuffer> })> = {
  xp: { url: xpUrl, period: 102.748 },
  kitty: { url: kittyUrl, period: 158 },
  goth: { url: windUrl, period: 104 },
  country: { url: countryUrl, period: 172 },
  vaporwave: { url: vaporwaveUrl, period: 128 },
  matrix: { url: matrixUrl, period: 120 },
  ...PIECES,
};
const LOOP_START = 0.5;
/** Played slower than recorded: the wind gets deeper, and its gusts longer and calmer. */
const WIND_SPEED = 0.7;

async function load(audio: BaseAudioContext, theme: ThemeId): Promise<AudioBuffer> {
  const recording = RECORDINGS[theme];
  if ("record" in recording) return recording.record();
  const response = await fetch(recording.url);
  if (!response.ok) throw new Error(`The ${theme} recording did not load (${response.status})`);
  return audio.decodeAudioData(await response.arrayBuffer());
}

/** Plays music for ever, from its beginning. */
function startMusic(audio: BaseAudioContext, to: AudioNode, recording: AudioBuffer, period: number) {
  const source = audio.createBufferSource();
  source.buffer = recording;
  source.loop = true;
  source.loopStart = LOOP_START;
  source.loopEnd = LOOP_START + period;
  const fade = gain(audio, 0);
  fade.gain.setValueAtTime(0, audio.currentTime);
  fade.gain.linearRampToValueAtTime(1, audio.currentTime + 1.5);
  source.connect(fade).connect(to);
  source.start();
  return source;
}

/** Plays the wind for ever, starting at `from` seconds into it. */
function startWind(audio: BaseAudioContext, to: AudioNode, recording: AudioBuffer, from: number) {
  const period = RECORDINGS.goth.period;
  const source = audio.createBufferSource();
  source.buffer = recording;
  source.playbackRate.value = WIND_SPEED;
  source.loop = true;
  source.loopStart = LOOP_START;
  source.loopEnd = LOOP_START + period;
  const fade = gain(audio, 0);
  fade.gain.setValueAtTime(0, audio.currentTime);
  fade.gain.linearRampToValueAtTime(1, audio.currentTime + 4);
  // Takes the edge off the leaves and fills out the low end. Much deeper than this, and laptop speakers lose it.
  const body = filter(audio, "lowshelf", 350);
  body.gain.value = 3;
  source.connect(filter(audio, "lowpass", 1300, 0.5)).connect(body).connect(fade).connect(to);
  source.start(0, LOOP_START + (from % period));
  return source;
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

/** White Noise: the sound of an empty building. Low notes that slowly beat, and a breath of air. */
function createHum(audio: BaseAudioContext, to: AudioNode): GainNode {
  const hum = gain(audio, 0);
  for (const [frequency, volume] of [[55, 0.5], [55.23, 0.4], [110, 0.34], [110.37, 0.26], [165.1, 0.1], [220.2, 0.07]]) {
    const voice = audio.createOscillator();
    voice.frequency.value = frequency;
    voice.connect(gain(audio, volume)).connect(hum);
    voice.start();
  }
  const air = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate);
  const samples = air.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  noise.buffer = air;
  noise.loop = true;
  noise.connect(filter(audio, "lowpass", 320, 0.4)).connect(gain(audio, 0.5)).connect(hum);
  noise.start();
  hum.connect(to);
  return hum;
}

// --------------------------------------------------------------- playing it

/** Music steps back while people write code. Goth's menu has quieter wind, so the singing is in front. */
const VOLUME: Record<ThemeId, Record<Scene, number>> = {
  xp: { menu: 1.6, workspace: 0.95 },
  kitty: { menu: 2.6, workspace: 1.7 },
  goth: { menu: 0.54, workspace: 0.88 },
  country: { menu: 3, workspace: 2.1 },
  vaporwave: { menu: 2.4, workspace: 1.6 },
  matrix: { menu: 2.6, workspace: 1.8 },
  glacial: { menu: 2.2, workspace: 1.5 },
  gameboy: { menu: 1.5, workspace: 0.8 },
  steampunk: { menu: 2, workspace: 1.3 },
  ukiyoe: { menu: 2.1, workspace: 1.3 },
  blueprint: { menu: 1.8, workspace: 1.1 },
};
const CHANT_VOLUME = 1;
const HUM_VOLUME = 0.045;
const isChanting = () => !isHiddenTheme() && scene === "menu" && currentTheme().id === "goth";

interface Player {
  audio: AudioContext;
  master: GainNode;
  /** The recording now playing, or on its way. */
  bed: { theme: ThemeId; volume: GainNode; source: AudioBufferSourceNode | null } | null;
  chant: GainNode;
  /** Made when first needed. */
  hum: GainNode | null;
  hall: AudioNode;
}

let scene: Scene = "menu";
let player: Player | null = null;
let nextPhrase = 0;
let phrases = 0;

const RETRY_MS = 30_000;

const wanted = () => ambienceSwitch.isOn() && ambienceLevel.get() > 0 && !document.hidden;

function build(audio: AudioContext): Player {
  const master = gain(audio, 0);
  master.connect(output(audio, "ambience"));
  const chant = gain(audio, 0);
  chant.connect(master);
  return { audio, master, bed: null, chant, hum: null, hall: createHall(audio, chant) };
}

/** Fades out the last theme's recording and brings in this one's. Fetched only once sound is really playing, so people who keep it off never download it. */
function changeBed(player: Player, theme: ThemeId) {
  const { audio, master, bed: old } = player;
  if (old) {
    old.volume.gain.setTargetAtTime(0, audio.currentTime, 0.4);
    old.source?.stop(audio.currentTime + 3); // which also lets go of its memory
  }
  const bed: Player["bed"] = { theme, volume: gain(audio, VOLUME[theme][scene]), source: null };
  bed.volume.connect(master);
  player.bed = bed;
  const start = () => {
    if (player.bed !== bed) return; // the visitor has moved on
    load(audio, theme).then(
      (recording) => {
        if (player.bed !== bed) return;
        const { period } = RECORDINGS[theme];
        bed.source =
          theme === "goth"
            ? // Somewhere different each time, so a visit does not always open the same way.
              startWind(audio, bed.volume, recording, Math.random() * period)
            : startMusic(audio, bed.volume, recording, period);
      },
      () => void setTimeout(start, RETRY_MS),
    );
  };
  // Not at once, so that clicking through the themes does not download them all.
  setTimeout(start, 350);
}

function update() {
  try {
    if (!player) {
      if (!wanted() || !maySound()) return;
      const audio = audioContext();
      // Browsers stay silent until the visitor clicks or types; startAmbience tries again then.
      if (audio.state !== "running") return;
      player = build(audio);
    }
    const { audio, master, chant, hall } = player;
    const now = audio.currentTime;
    master.gain.setTargetAtTime(wanted() ? 1 : 0, now, wanted() ? 0.9 : 0.2);
    const theme = currentTheme().id;
    const isHidden = isHiddenTheme();
    if (player.bed?.theme !== theme && wanted() && !isHidden) changeBed(player, theme);
    const bed = player.bed;
    bed?.volume.gain.setTargetAtTime(bed.theme === theme && !isHidden ? VOLUME[theme][scene] : 0, now, 1);
    if (isHidden) player.hum ??= createHum(audio, master);
    player.hum?.gain.setTargetAtTime(isHidden ? HUM_VOLUME : 0, now, isHidden ? 2 : 0.4);
    chant.gain.setTargetAtTime(isChanting() ? CHANT_VOLUME : 0, now, 0.7);
    if (isChanting() && wanted() && nextPhrase < now + 2) {
      nextPhrase = Math.max(nextPhrase, now + 0.3);
      singPhrase(audio, hall, nextPhrase, phrases++);
      nextPhrase += PHRASE_SECONDS - 0.8; // the next breath starts as this one fades
    }
  } catch {
    // No sound device. The site works the same without it.
  }
}

/** Says which page is showing: menus are livelier than the editor. */
export function setScene(next: Scene) {
  scene = next;
  update();
}

export function startAmbience() {
  const wake = () => {
    if (!wanted() || !maySound()) return;
    try {
      const audio = audioContext();
      if (audio.state === "running") update();
      else void audio.resume().then(update, () => {});
    } catch {
      // As above.
    }
  };
  for (const event of ["pointerdown", "keydown", "touchend"]) window.addEventListener(event, wake, true);
  for (const setting of [ambienceSwitch, ambienceLevel])
    setting.onChange(() => {
      wake();
      update();
    });
  onThemeChange(update);
  document.addEventListener("visibilitychange", update);
  setInterval(update, 1000);
}
