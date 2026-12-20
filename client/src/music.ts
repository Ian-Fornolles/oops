/**
 * Background music for Glacial, GameBoy, Steampunk, Ukiyo-e and Blueprint, written out here as notes and played by the browser
 * into a recording, once, when the theme is first heard. ambience.ts then treats it like any other.
 */

const RATE = 32_000;
/** Whatever still sounds at the end is laid over the beginning, so the loop has no seam. */
const TAIL = 6;
/** How loud each piece comes out, as the root mean square of its samples. */
const LOUDNESS = 0.06;
/** A little more than one round, because ambience.ts turns the loop inside the recording. */
const SPARE = 1;

type Write = (audio: OfflineAudioContext, to: AudioNode, period: number) => void;

/** The same "random" numbers every time, so a piece sounds as it was written. */
function dice(seed: number) {
  return (low: number, high: number) => {
    seed = (seed * 16_807) % 2_147_483_647;
    return low + (seed / 2_147_483_647) * (high - low);
  };
}

/** The stretch being recorded. Notes outside it are left for another one. */
let take = { from: 0, until: 0, hasBeds: true };

/**
 * Records a piece in short takes and adds them up. All at once would be slow: the browser works on every note of
 * a recording the whole way through it, so many notes over a long time cost far more than the same ones in parts.
 */
async function compose(period: number, write: Write, stretch = 4): Promise<AudioBuffer> {
  const length = Math.round(period * RATE);
  const loop = new AudioBuffer({ numberOfChannels: 2, length: length + SPARE * RATE, sampleRate: RATE });
  const sides = [new Float32Array(length), new Float32Array(length)];
  for (let from = 0; from < period; from += stretch) {
    // The first take is as long as the piece, for what sounds all the way through.
    const seconds = from ? Math.min(stretch, period - from) : period;
    const audio = new OfflineAudioContext(2, Math.ceil((seconds + TAIL) * RATE), RATE);
    take = { from, until: from + stretch, hasBeds: !from };
    write(audio, audio.destination, period);
    const played = await audio.startRendering();
    const start = Math.round(from * RATE);
    sides.forEach((samples, side) => {
      const part = played.getChannelData(side);
      for (let i = 0; i < part.length; i++) samples[(start + i) % length] += part[i];
    });
  }
  let [energy, peak] = [0, 0];
  for (const samples of sides)
    for (const sample of samples) {
      energy += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
    }
  const level = Math.min(LOUDNESS / Math.sqrt(energy / (2 * length)), 0.9 / peak);
  sides.forEach((samples, side) => {
    const out = loop.getChannelData(side);
    for (let i = 0; i < out.length; i++) out[i] = samples[i % length] * level;
  });
  return loop;
}

interface Note {
  at: number;
  seconds: number;
  pitch: number;
  volume: number;
  type?: OscillatorType;
  wave?: PeriodicWave;
  /** How long it takes to come up and to die away. */
  attack?: number;
  release?: number;
  side?: number;
}

function play(audio: BaseAudioContext, to: AudioNode, { at, seconds, pitch, volume, type = "sine", wave, attack = 0.004, release = 0.02, side = 0 }: Note) {
  if (at < take.from || at >= take.until) return;
  at -= take.from;
  const voice = audio.createOscillator();
  if (wave) voice.setPeriodicWave(wave);
  else voice.type = type;
  voice.frequency.value = pitch;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + attack);
  gain.gain.setValueAtTime(volume, Math.max(at + attack, at + seconds - release));
  gain.gain.linearRampToValueAtTime(0, Math.max(at + attack, at + seconds - release) + release);
  const pan = audio.createStereoPanner();
  pan.pan.value = side;
  voice.connect(gain).connect(pan).connect(to);
  voice.start(at);
  voice.stop(Math.max(at + attack, at + seconds - release) + release + 0.02);
}

/** Something struck that rings out: glass, or the comb of a music box. */
function strike(audio: BaseAudioContext, to: AudioNode, at: number, pitch: number, volume: number, seconds: number, overtones: [number, number][], side = 0) {
  if (at < take.from || at >= take.until) return;
  at -= take.from;
  for (const [ratio, share] of [[1, 1] as [number, number], ...overtones]) {
    const voice = audio.createOscillator();
    voice.frequency.value = pitch * ratio;
    const gain = audio.createGain();
    const length = seconds / Math.sqrt(ratio);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume * share, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const pan = audio.createStereoPanner();
    pan.pan.value = side;
    voice.connect(gain).connect(pan).connect(to);
    voice.start(at);
    voice.stop(at + length);
  }
}

function noiseOf(audio: BaseAudioContext, seconds: number, seed: number) {
  const buffer = audio.createBuffer(1, Math.ceil(seconds * audio.sampleRate), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  const roll = dice(seed);
  for (let i = 0; i < samples.length; i++) samples[i] = roll(-1, 1);
  return buffer;
}

/** Filtered noise for a moment: a drum, a tick, or a breath of steam. */
function burst(audio: BaseAudioContext, to: AudioNode, noise: AudioBuffer, at: number, seconds: number, volume: number, type: BiquadFilterType, pitch: number, attack = 0.002) {
  if (at < take.from || at >= take.until) return;
  const somewhere = (at * 7) % noise.duration;
  at -= take.from;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = pitch;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter).connect(gain).connect(to);
  source.start(at, somewhere);
  source.stop(at + seconds);
}

/** Noise for the whole piece. It fades in while its own end fades out on top, so it has no seam either. */
function bed(audio: BaseAudioContext, to: AudioNode, noise: AudioBuffer, period: number, volume: number, pitch: number, swell: { by: number; times: number; phase: number }) {
  if (!take.hasBeds) return;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  const gain = audio.createGain();
  // Both swell a whole number of times, so they end where they began.
  const steps = 256;
  const wave = (i: number) => 0.5 + 0.5 * Math.sin((i / (steps - 1)) * Math.PI * 2 * swell.times + swell.phase);
  filter.frequency.setValueCurveAtTime(Float32Array.from({ length: steps }, (_, i) => pitch * (0.7 + wave(i) * 0.7)), 0, period);
  gain.gain.setValueCurveAtTime(Float32Array.from({ length: steps }, (_, i) => volume * (1 - swell.by + swell.by * wave(i))), 0, period);
  const fade = audio.createGain();
  const blend = 3;
  const quarter = (from: number) => Float32Array.from({ length: 32 }, (_, i) => Math.sin((Math.abs(from - i / 31) * Math.PI) / 2));
  fade.gain.setValueCurveAtTime(quarter(0), 0, blend);
  fade.gain.setValueCurveAtTime(quarter(1), period, blend);
  source.connect(filter).connect(gain).connect(fade).connect(to);
  source.start(0);
  source.stop(period + blend);
}

/** Repeats that get quieter, one on each side. */
function echo(audio: BaseAudioContext, to: AudioNode, seconds: number, amount: number): AudioNode {
  const entrance = audio.createGain();
  entrance.connect(to);
  const delay = audio.createDelay(2);
  delay.delayTime.value = seconds;
  const again = audio.createGain();
  again.gain.value = amount;
  const soften = audio.createBiquadFilter();
  soften.frequency.value = 3200;
  entrance.connect(delay).connect(soften).connect(again).connect(delay);
  again.connect(to);
  return entrance;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// ------------------------------------------------------------ Glacial: wind on open ice, slow chords, and glass

const ICE_CHORDS = [[40, 59, 66, 71], [36, 55, 64, 71], [43, 59, 62, 69], [38, 57, 64, 66], [40, 59, 67, 74], [36, 60, 64, 71], [45, 57, 64, 71], [47, 59, 66, 69]];
const ICE_SCALE = [76, 78, 79, 83, 86, 88, 90, 91];

const ice: Write = (audio, to, period) => {
  const roll = dice(11);
  const noise = noiseOf(audio, 7.3, 5);
  bed(audio, to, noise, period, 0.16, 420, { by: 0.7, times: 5, phase: 0 });
  bed(audio, to, noise, period, 0.045, 1500, { by: 0.85, times: 7, phase: 2 });
  const far = echo(audio, to, 0.62, 0.45);
  const each = period / ICE_CHORDS.length;
  ICE_CHORDS.forEach((chord, i) =>
    chord.forEach((midi, voice) => {
      for (const detune of [-0.06, 0.06])
        play(audio, far, { at: i * each + voice * 0.25, seconds: each + 1.5, pitch: hz(midi + detune), volume: voice ? 0.028 : 0.05, type: voice ? "sine" : "triangle", attack: 3, release: 3, side: detune * 9 });
    }),
  );
  const ring: [number, number][] = [[2.76, 0.28], [5.4, 0.1]];
  for (let at = 1; at < period - 0.5; at += roll(0.9, 3.4)) {
    const chord = ICE_CHORDS[Math.floor(at / each) % ICE_CHORDS.length];
    const pitch = roll(0, 1) < 0.5 ? chord[1 + Math.floor(roll(0, 3))] + 24 : ICE_SCALE[Math.floor(roll(0, ICE_SCALE.length))];
    strike(audio, far, at, hz(pitch), roll(0.02, 0.055), roll(1.6, 3), ring, roll(-0.7, 0.7));
    if (roll(0, 1) < 0.35) strike(audio, far, at + 0.16, hz(pitch + 7), 0.022, 1.6, ring, roll(-0.7, 0.7));
  }
};

// ------------------------------------------------------------ GameBoy: two pulses, a wave and noise, like its sound chip

const STEP = 0.11;
/** One letter for each half beat, and a dot to hold or rest. Small letters are an octave up. */
const TUNE_A = ["E.G.c.G.", "D.G.B.A.", "C.E.A.GE", "F.A.c.A.", "G.E.C.E.", "D.G.B.dB", "A.F.A.c.", "B.A.G.D."];
const TUNE_B = ["A.A.cBA.", "G.E.G.B.", "A.F.A.c.", "G.E.C...", "D.F.A.F.", "E.A.c.e.", "d.c.A.F.", "G.A.B.d."];
const TUNE_END = [...TUNE_A.slice(0, 6), "c.A.F.A.", "G.B.c..."];
const CHORDS_A = ["C", "G", "Am", "F", "C", "G", "F", "G"];
const CHORDS_B = ["Am", "Em", "F", "C", "Dm", "Am", "F", "G"];
const CHORD_NOTES: Record<string, number[]> = { C: [48, 52, 55], G: [43, 47, 50], Am: [45, 48, 52], F: [41, 45, 48], Em: [40, 43, 47], Dm: [50, 53, 57] };
const LETTERS: Record<string, number> = { C: 72, D: 74, E: 76, F: 77, G: 79, A: 81, B: 83 };

/** A square wave that is high for only part of the time, which gives it an edge. */
function pulse(audio: BaseAudioContext, share: number) {
  const sines = Float32Array.from({ length: 24 }, (_, n) => (n ? (2 / (n * Math.PI)) * Math.sin(n * Math.PI * share) : 0));
  return audio.createPeriodicWave(sines, new Float32Array(24));
}

const chip: Write = (audio, to) => {
  const quarter = pulse(audio, 0.25);
  const eighth = pulse(audio, 0.125);
  const noise = noiseOf(audio, 2, 3);
  const bars = [...TUNE_A, ...TUNE_A.slice(0, 7), "G.B.d.G.", ...TUNE_B, ...TUNE_END];
  const chords = [...CHORDS_A, ...CHORDS_A, ...CHORDS_B, ...CHORDS_A.slice(0, 7), "C"];
  bars.forEach((bar, b) => {
    const start = b * 16 * STEP;
    [...bar].forEach((letter, i) => {
      if (letter === ".") return;
      let hold = 1;
      while (bar[i + hold] === ".") hold++;
      const midi = LETTERS[letter.toUpperCase()] + (letter === letter.toUpperCase() ? 0 : 12) - 12;
      play(audio, to, { at: start + i * 2 * STEP, seconds: Math.min(hold, 3) * 2 * STEP * 0.85, pitch: hz(midi), volume: 0.16, wave: quarter, release: 0.06, side: -0.15 });
    });
    const notes = CHORD_NOTES[chords[b]];
    for (let i = 0; i < 16; i++) {
      const at = start + i * STEP;
      play(audio, to, { at, seconds: STEP * 0.7, pitch: hz(notes[[0, 1, 2, 1][i % 4]] + 12), volume: 0.06, wave: eighth, release: 0.03, side: 0.25 });
      if (i % 4 === 0 || i % 16 === 14) play(audio, to, { at, seconds: STEP * 1.8, pitch: hz(notes[i % 8 === 4 ? 2 : 0] - (notes[0] > 46 ? 12 : 0)), volume: 0.3, type: "triangle", release: 0.04 });
      if (i % 2 === 0) burst(audio, to, noise, at, 0.035, 0.05, "highpass", 7000);
      if (i % 8 === 4) burst(audio, to, noise, at, 0.11, 0.16, "bandpass", 2400);
    }
  });
};

// ------------------------------------------------------------ Steampunk: a music box waltz over a running machine

const BEAT = 0.5;
const WALTZ = ["Dm", "Dm", "Gm", "A", "Dm", "Bb", "Gm", "A", "Dm", "F", "C", "Dm", "Bb", "Gm", "A", "Dm", "F", "F", "C", "C", "Gm", "Dm", "A", "A", "Dm", "Bb", "F", "C", "Gm", "A", "Dm", "Dm"];
const WALTZ_NOTES: Record<string, number[]> = { Dm: [50, 57, 62, 65], Gm: [43, 58, 62, 67], A: [45, 57, 61, 67], Bb: [46, 58, 62, 65], F: [41, 57, 60, 65], C: [48, 55, 60, 64] };
/** One note for each beat, as steps of the keyboard; 0 rests. */
const BOX = [
  74, 77, 81, 80, 81, 0, 79, 82, 86, 85, 81, 0, 77, 81, 86, 86, 82, 77, 79, 82, 79, 76, 0, 73,
  74, 77, 81, 84, 81, 77, 79, 76, 72, 74, 0, 69, 77, 74, 70, 79, 74, 70, 73, 76, 79, 77, 74, 0,
  84, 0, 81, 77, 81, 84, 82, 79, 76, 79, 0, 72, 82, 79, 74, 81, 77, 74, 76, 73, 69, 73, 76, 79,
  81, 77, 74, 82, 77, 74, 84, 81, 77, 79, 76, 72, 74, 70, 67, 73, 69, 76, 74, 0, 69, 74, 0, 0,
];

const workshop: Write = (audio, to, period) => {
  const noise = noiseOf(audio, 5.1, 9);
  bed(audio, to, noise, period, 0.1, 130, { by: 0.5, times: 8, phase: 1 }); // the boiler
  const room = echo(audio, to, 0.375, 0.3);
  const reeds = audio.createBiquadFilter();
  reeds.frequency.value = 1100;
  reeds.connect(room);
  WALTZ.forEach((chord, bar) => {
    const start = bar * 3 * BEAT;
    const [bass, ...upper] = WALTZ_NOTES[chord];
    play(audio, room, { at: start, seconds: BEAT * 1.5, pitch: hz(bass), volume: 0.2, type: "triangle", attack: 0.02, release: 0.35 });
    for (const beat of [1, 2])
      for (const midi of upper)
        play(audio, reeds, { at: start + beat * BEAT, seconds: BEAT * 0.6, pitch: hz(midi + (beat - 1.5) * 0.08), volume: 0.026, type: "sawtooth", attack: 0.03, release: 0.14, side: beat === 1 ? -0.3 : 0.3 });
    for (let beat = 0; beat < 3; beat++) {
      const note = BOX[bar * 3 + beat];
      if (note) strike(audio, room, start + beat * BEAT, hz(note), 0.085, 1.5, [[3.01, 0.22], [5.9, 0.08]], 0.1);
      // The clock on the wall: tick, then tock
      for (const half of [0, 1]) burst(audio, to, noise, start + (beat + half / 2) * BEAT, 0.03, half ? 0.05 : 0.09, "bandpass", half ? 1900 : 2800);
    }
    if (bar % 8 === 7) burst(audio, to, noise, start + BEAT, 1.3, 0.05, "highpass", 2600, 0.25);
    if (bar % 4 === 0) burst(audio, to, noise, start, 0.16, 0.2, "bandpass", 190);
  });
};

// ------------------------------------------------------------ Ukiyo-e: a koto by the sea, as in Hokusai's day

/**
 * The thirteen strings of a koto in hirajoshi, the tuning Yatsuhashi Kengyo made the standard in the 17th century.
 * The first string sounds the same as the fifth.
 */
const STRINGS = [62, 55, 57, 58, 62, 63, 67, 69, 70, 74, 75, 79, 81];
/** What the left hand does to a string: press it before plucking or after, or pull it slack for a moment. */
type Left = "" | "press" | "after" | "pull";
type Pluck = [beat: number, string: number, left?: Left, force?: number];

/** Two strings with one stroke of the finger. */
const sweep = (beat: number, low: number): Pluck[] => [[beat, low, "", 0.9], [beat + 0.07, low + 1, "", 1]];
/** Two strings an octave apart, pinched between thumb and finger. */
const pinch = (beat: number, low: number, high: number): Pluck[] => [[beat, low, "", 0.8], [beat, high, "", 0.9]];
/** The old pattern of danmono: forefinger twice, middle finger twice, and the thumb answers. */
const kakezume = (beat: number, low: number, high: number): Pluck[] => [[beat, low + 2], [beat + 0.5, low + 3], [beat + 1, low], [beat + 1.5, low + 1], [beat + 2, high, "", 1.1]];
/** Kororin: the thumb falls over three strings. */
const kororin = (beat: number, high: number): Pluck[] => [[beat, high], [beat + 0.75, high - 1, "", 0.7], [beat + 1, high - 2, "", 0.9]];
/** Sararin: a shiver on the top strings, and then down over the others like water. */
const sararin = (beat: number): Pluck[] => [
  ...[0, 0.14, 0.27, 0.39, 0.5].map((b, i): Pluck => [beat + b, 13 - (i % 2), "", 0.4 + i * 0.05]),
  ...[11, 10, 9, 8, 7, 6].map((string, i): Pluck => [beat + 1 + i * 0.13, string, "", 0.62 - i * 0.04]),
];

/**
 * A dan of 52 beats like those of the danmono, the pieces for koto alone that were already classics then, and a closing one of 28.
 * The tune is new. Four beats to a line.
 */
const DAN: Pluck[][] = [
  [[0, 5, "", 1.1], [2, 9, "pull"]],
  [[0, 8], [1, 7], [2, 8, "after"]],
  [[0, 5], [1, 6], [1.5, 5], [2, 4], [3, 3]],
  [...sweep(0, 1), [2, 10, "pull", 1.1]],
  [...kororin(0, 10), [2, 7, "press"], [3, 8]],
  [[0, 5], [1.5, 6], [2, 5], [3, 10]],
  [...kakezume(0, 2, 7), [3, 8, "after"]],
  [[0, 10], [0.5, 11], [1, 10], [2, 9], [2.5, 8], [3, 7]],
  [...pinch(0, 5, 10), [1.5, 9], [2, 8, "press"], [3, 7]],
  [...kakezume(0, 3, 8), [3, 10], [3.5, 11]],
  [[0, 12, "", 1.1], [0.5, 11], [1, 10], [1.5, 9], ...kororin(2, 10)],
  [...sararin(0), [2.5, 5], [3, 6], [3.5, 7]],
  [[0, 8, "after"], [1, 7], [1.5, 6], ...sweep(2, 2), [3, 5]],
  [...pinch(0, 3, 8), [1, 10], [1.5, 11], [2, 13, "", 1.1], [3, 12]],
  [[0, 11, "pull"], [1, 10], [1.5, 9], [2, 8], [2.5, 7], [3, 6]],
  [...kakezume(0, 2, 10), [2.5, 9], [3, 8], [3.5, 7]],
  [[0, 6], [1, 5], [2, 4, "press"], [3, 5]],
  [...sararin(0), [3, 8, "after"]],
  [[0, 7], [1.5, 6], [2, 5, "pull"]],
  [...sweep(0, 1), [2, 10, "", 0.8]],
];
const BEATS = DAN.length * 4;
/** Beats a minute at each line: slow to begin with, pressing on, and holding back at the end, as a dan is played. */
const PACES = DAN.map((_, i) => (i < 12 ? 50 + 26 * Math.sin((i / 12) * Math.PI * 0.5) : 76 - 30 * ((i - 12) / 7) ** 1.8));
const LINES = PACES.reduce<number[]>((starts, pace) => [...starts, starts[starts.length - 1] + 240 / pace], [0]);
const KOTO_SECONDS = LINES[DAN.length];
/** When a beat falls, in seconds. */
const beatAt = (beat: number) => {
  const line = Math.min(DAN.length - 1, Math.floor(beat / 4));
  return LINES[line] + ((beat - line * 4) * 60) / PACES[line];
};

/**
 * A silk string struck by an ivory plectrum near the bridge, worked out as it really moves: a wave runs up and down it,
 * and loses a little of its edge every time (the method of Karplus and Strong).
 */
function silkString(pitch: number, seed: number) {
  const seconds = 5;
  const samples = new Float32Array(seconds * RATE);
  const roll = dice(seed);
  // How much of its edge it loses: less on the short strings, which would go dull at once.
  const soft = 0.24 - 0.17 * Math.min(1, pitch / 900);
  const period = RATE / pitch - soft;
  const whole = Math.floor(period - 0.2);
  const rest = period - whole;
  const pass = (1 - rest) / (1 + rest);
  const keep = 0.001 ** (1 / (pitch * (6.2 - 3.4 * Math.min(1, pitch / 900))));
  const line = new Float32Array(whole);
  const near = Math.max(2, Math.round(whole * 0.11));
  let smooth = 0;
  const pluck = Float32Array.from({ length: whole }, () => (smooth += 0.62 * (roll(-1, 1) - smooth)));
  // Where it is plucked, some overtones are missing.
  for (let i = 0; i < whole; i++) line[i] = pluck[i] - 0.9 * pluck[(i + whole - near) % whole];
  let [before, lastIn, lastOut] = [0, 0, 0];
  for (let i = 0, at = 0; i < samples.length; i++) {
    const now = line[at];
    const worn = keep * ((1 - soft) * now + soft * before);
    before = now;
    const out = pass * worn + lastIn - pass * lastOut;
    [lastIn, lastOut] = [worn, out];
    line[at] = out;
    at = (at + 1) % whole;
    samples[i] = now;
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const fade = RATE * 0.4;
  for (let i = 0; i < samples.length; i++) samples[i] *= Math.min(1, (samples.length - i) / fade) / peak;
  const buffer = new AudioBuffer({ numberOfChannels: 1, length: samples.length, sampleRate: RATE });
  buffer.copyToChannel(samples, 0);
  return buffer;
}

/** A wooden room open to the garden: a short, dark echo. */
function woodenRoom(audio: BaseAudioContext, to: AudioNode) {
  const into = audio.createGain();
  const room = audio.createConvolver();
  const heard = audio.createBuffer(2, RATE * 1.1, RATE);
  for (let side = 0; side < 2; side++) {
    const samples = heard.getChannelData(side);
    const roll = dice(71 + side);
    let dark = 0;
    for (let i = 0; i < samples.length; i++) samples[i] = dark += 0.3 * (roll(-1, 1) * Math.exp(-i / (RATE * 0.19)) - dark);
  }
  room.buffer = heard;
  const wet = audio.createGain();
  wet.gain.value = 0.32;
  // The body is a hollow trunk of paulownia, which hums along with these notes.
  const trunk = audio.createBiquadFilter();
  trunk.type = "peaking";
  trunk.frequency.value = 260;
  trunk.gain.value = 4;
  const lid = audio.createBiquadFilter();
  lid.type = "peaking";
  lid.frequency.value = 1250;
  lid.gain.value = 3;
  into.connect(trunk).connect(lid).connect(to);
  lid.connect(room).connect(wet).connect(to);
  return into;
}

/** A temple bell far away: its tones do not quite agree, so it beats as it dies. */
const BELL: [number, number][] = [[1.006, 0.8], [2.02, 0.5], [2.74, 0.35], [2.755, 0.3], [3.9, 0.14], [5.2, 0.06]];

function seaside(): Write {
  const strings = new Map<number, AudioBuffer>();
  return (audio, to, period) => {
    const noise = noiseOf(audio, 5.3, 17);
    // Surf on the beach of Kanagawa, coming and going, and the wind in the pines behind it
    bed(audio, to, noise, period, 0.034, 420, { by: 0.75, times: 11, phase: 0 });
    bed(audio, to, noise, period, 0.01, 1500, { by: 0.7, times: 11, phase: -0.7 });
    const air = woodenRoom(audio, to);
    const roll = dice(23);
    DAN.forEach((notes, line) => {
      for (const [beat, string, left = "", force = 1] of notes) {
        // Hands are never quite on time, nor quite as strong.
        const at = beatAt(line * 4 + beat) + 0.03 + roll(0, 0.022);
        const strength = force * roll(0.86, 1.08);
        if (at < take.from || at >= take.until) continue;
        let wave = strings.get(string);
        if (!wave) strings.set(string, (wave = silkString(hz(STRINGS[string - 1]), 100 + string)));
        const start = at - take.from;
        const source = audio.createBufferSource();
        source.buffer = wave;
        const bend = source.playbackRate;
        const up = 2 ** (2 / 12);
        bend.setValueAtTime(left === "press" ? up : 1.004, start);
        if (left !== "press") bend.linearRampToValueAtTime(1, start + 0.07);
        if (left === "after") {
          bend.setValueAtTime(1, start + 0.34);
          bend.linearRampToValueAtTime(up, start + 0.46);
          bend.setValueAtTime(up, start + 0.95);
          bend.linearRampToValueAtTime(1, start + 1.15);
        }
        if (left === "pull") {
          bend.setValueAtTime(1, start + 0.3);
          bend.linearRampToValueAtTime(2 ** (-0.9 / 12), start + 0.48);
          bend.linearRampToValueAtTime(1, start + 0.78);
        }
        const gain = audio.createGain();
        gain.gain.value = 0.3 * strength;
        // A softer stroke is a darker one.
        const tone = audio.createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = 2600 + 4200 * Math.min(1, strength);
        const pan = audio.createStereoPanner();
        pan.pan.value = (string - 7) / 16;
        source.connect(tone).connect(gain).connect(pan).connect(air);
        source.start(start);
        burst(audio, air, noise, at, 0.018, 0.05 * strength, "bandpass", 3100); // the ivory
      }
    });
    for (const beat of [0, BEATS / 2]) strike(audio, to, beatAt(beat) + 1.2, 98, 0.05, 6, BELL, -0.55);
    // A bush warbler in the garden: a long clear note, and then its flourish
    for (const beat of [BEATS * 0.3, BEATS * 0.78]) {
      const at = beatAt(beat);
      play(audio, air, { at, seconds: 0.85, pitch: 1480, volume: 0.011, attack: 0.5, release: 0.12, side: 0.6 });
      for (const [wait, pitch, seconds] of [[0.95, 2450, 0.07], [1.05, 3100, 0.09], [1.17, 2250, 0.16]]) play(audio, air, { at: at + wait, seconds, pitch, volume: 0.013, attack: 0.015, release: 0.04, side: 0.6 });
    }
  };
}

// ------------------------------------------------------------ Blueprint: a drawing office at night

const TAP = 0.25;
const SHEETS = [[48, 64, 67, 71, 74], [45, 64, 67, 72, 76], [41, 60, 64, 69, 72], [43, 62, 67, 69, 74], [52, 62, 67, 71, 74], [45, 60, 64, 67, 71], [50, 65, 69, 72, 76], [43, 60, 65, 69, 74]];
/** Which note of the chord each tap plays. Minus one rests. */
const TAPS = [1, -1, 3, 2, -1, 4, -1, 3, 1, -1, 2, 4, -1, 3, 2, -1];

const office: Write = (audio, to, period) => {
  const noise = noiseOf(audio, 4.7, 31);
  bed(audio, to, noise, period, 0.035, 210, { by: 0.4, times: 5, phase: 2 }); // the lamp and the pipes
  const room = echo(audio, to, TAP * 3, 0.34);
  for (let bar = 0; bar < 16; bar++) {
    const start = bar * 16 * TAP;
    const notes = SHEETS[bar % 8];
    play(audio, to, { at: start, seconds: 15 * TAP, pitch: hz(notes[0]), volume: 0.16, attack: 0.25, release: 0.9 });
    for (const [i, midi] of notes.slice(1, 4).entries()) play(audio, room, { at: start, seconds: 15 * TAP, pitch: hz(midi - 12 + i * 0.03), volume: 0.022, type: "triangle", attack: 1.2, release: 1.4, side: (i - 1) * 0.5 });
    TAPS.forEach((which, i) => {
      if (which < 0 || (bar % 4 === 3 && i > 9)) return;
      strike(audio, room, start + i * TAP, hz(notes[which] + (bar > 7 && i % 8 === 5 ? 12 : 0)), i % 8 ? 0.05 : 0.07, 0.75, [[4, 0.18], [9.2, 0.04]], i % 2 ? 0.35 : -0.35);
    });
    for (const i of [0, 4, 8, 12]) burst(audio, to, noise, start + i * TAP, 0.025, 0.035, "bandpass", i % 8 ? 3800 : 2600);
    // Somebody rules three lines.
    if (bar % 4 === 2) for (const i of [0, 1, 2.6]) burst(audio, to, noise, start + 1.5 + i * 0.5, 0.36, 0.03, "bandpass", 4600, 0.1);
  }
};

/** Seconds in one round of each piece, and how to play it into a recording. */
export const PIECES = {
  // Its few notes are longer than a short take.
  glacial: { period: 64, record: () => compose(64, ice, 64) },
  gameboy: { period: 32 * 16 * STEP, record: () => compose(32 * 16 * STEP, chip) },
  steampunk: { period: WALTZ.length * 3 * BEAT, record: () => compose(WALTZ.length * 3 * BEAT, workshop) },
  ukiyoe: { period: KOTO_SECONDS, record: () => compose(KOTO_SECONDS, seaside()) },
  blueprint: { period: 16 * 16 * TAP, record: () => compose(16 * 16 * TAP, office) },
};
