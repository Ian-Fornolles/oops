import type { ThemeId } from "./themes.ts";

/** The small sounds of Glacial, GameBoy, Steampunk, Ukiyo-e and Blueprint, made in the browser from tones and noise. sounds.ts plays them. */

export type Cue =
  | "key" | "space" | "enter" | "delete" | "save"
  /** Buttons: Run, the console's Clear, and all others. */
  | "run" | "clear" | "press"
  /** The surprises: ice breaking, a gear landing, the sea rolling past, and a model on a string being flicked. */
  | "shatter" | "clank" | "wave" | "twang"
  /** GameBoy's game. */
  | "move" | "turn" | "land" | "line" | "level" | "over";

/** What sounds are made of. Times are in seconds, pitches in Hz. */
export interface Kit {
  tone(from: number, to: number, seconds: number, volume: number, delay?: number, type?: OscillatorType): void;
  tick(pitch: number, volume: number, delay?: number): void;
  /** Rushing air whose brightness slides from one pitch to another. */
  hiss(from: number, to: number, seconds: number, volume: number, delay?: number): void;
}

const pick = (from: number[]) => from[Math.floor(Math.random() * from.length)];
const vary = (amount = 0.08) => 1 - amount + Math.random() * amount * 2;

/** A struck piece of glass. Its overtones are out of tune with each other, which is what makes it glass. */
function glass(kit: Kit, pitch: number, seconds: number, volume: number, delay = 0) {
  kit.tone(pitch, pitch * 0.998, seconds, volume, delay, "sine");
  kit.tone(pitch * 2.76, pitch * 2.75, seconds * 0.45, volume * 0.35, delay, "sine");
  kit.tone(pitch * 5.4, pitch * 5.38, seconds * 0.18, volume * 0.14, delay, "sine");
}
const ICE_NOTES = [1174.7, 1318.5, 1568, 1760, 1975.5];

function glacial(kit: Kit, cue: Cue) {
  const { tick, hiss } = kit;
  switch (cue) {
    case "space":
      tick(3000, 0.7);
      return glass(kit, 880 * vary(0.03), 0.2, 0.22);
    case "enter":
      tick(4200, 0.8);
      glass(kit, 1568, 0.24, 0.2);
      return glass(kit, 1174.7, 0.4, 0.2, 0.07);
    case "delete":
      // A hairline crack
      tick(5200, 0.9);
      tick(3800, 0.7, 0.025);
      return glass(kit, 2349 * vary(0.04), 0.1, 0.12, 0.01);
    case "save":
      return [1174.7, 1568, 1975.5, 2349.3].forEach((pitch, i) => glass(kit, pitch, 1.1, 0.17, i * 0.09));
    case "run":
      hiss(500, 1800, 0.7, 0.16);
      return [784, 987.8, 1174.7, 1568, 1975.5].forEach((pitch, i) => glass(kit, pitch, 0.9, 0.15, i * 0.06));
    case "clear":
      hiss(1600, 350, 1.1, 0.24);
      return [1568, 1174.7, 784].forEach((pitch, i) => glass(kit, pitch, 0.6, 0.1, i * 0.09));
    case "press":
      hiss(900, 500, 0.25, 0.06);
      return glass(kit, pick(ICE_NOTES) / 2, 0.5, 0.13);
    case "shatter":
      for (let i = 0; i < 9; i++) tick(2600 + Math.random() * 4500, 1.2 - i * 0.1, i * 0.018 * vary(0.5));
      for (let i = 0; i < 7; i++) glass(kit, pick(ICE_NOTES) * vary(0.1) * (i % 2 ? 1.5 : 1), 0.3, 0.1, 0.02 + Math.random() * 0.22);
      return;
    default:
      tick(4600 * vary(), 0.6);
      return glass(kit, pick(ICE_NOTES) * vary(0.01), 0.17, 0.2);
  }
}

function gameboy({ tone, tick, hiss }: Kit, cue: Cue) {
  // Square waves are loud for their size.
  const blip = (pitch: number, delay = 0, seconds = 0.06, volume = 0.2) => tone(pitch, pitch * 0.999, seconds, volume, delay, "square");
  const run = (pitches: number[], gap: number, seconds = 0.08) => pitches.forEach((pitch, i) => blip(pitch, i * gap, i === pitches.length - 1 ? seconds * 3 : seconds));
  switch (cue) {
    case "space":
      tick(1300, 2);
      return blip(392, 0.004);
    case "enter":
      tick(1700, 1.8);
      blip(659.3, 0.004);
      return blip(987.8, 0.06, 0.1);
    case "delete":
      tick(2100, 1.6);
      return tone(740, 330, 0.09, 0.13, 0.004, "square");
    case "save":
    case "level":
      return run([523.3, 659.3, 784, 1046.5, 1318.5], 0.065);
    case "run":
      return run([392, 523.3, 659.3, 523.3, 784, 1046.5], 0.06);
    case "clear":
      return run([1046.5, 784, 587.3, 392, 293.7], 0.055, 0.06);
    case "press":
      tick(1500, 2.2);
      return blip(784, 0.004, 0.05, 0.1);
    case "move":
      return blip(330, 0, 0.035, 0.15);
    case "turn":
      blip(587.3, 0, 0.035, 0.1);
      return blip(880, 0.03, 0.04, 0.1);
    case "land":
      hiss(900, 200, 0.09, 0.35);
      return tone(220, 90, 0.12, 0.3, 0, "square");
    case "line":
      hiss(3000, 800, 0.3, 0.12);
      return run([659.3, 880, 1174.7, 1760], 0.05);
    case "over":
      return run([523.3, 493.9, 466.2, 440, 349.2, 261.6], 0.14, 0.15);
    default:
      tick(1900 * vary(), 1.9);
      return blip(pick([523.3, 587.3, 659.3, 784, 880]), 0.004, 0.045, 0.12);
  }
}

function steampunk({ tone, tick, hiss }: Kit, cue: Cue) {
  /** A type bar hitting the paper: a snap, a thud, and the frame ringing for a moment. */
  const strike = (pitch: number, volume: number, delay = 0) => {
    tick(pitch * vary(), 2.4 * volume, delay);
    tick(950, 1.6 * volume, delay + 0.006);
    tone(240, 120, 0.06, 0.3 * volume, delay, "triangle");
    tone(3150 * vary(0.02), 3140, 0.05, 0.035 * volume, delay, "sine");
  };
  const bell = (pitch: number, delay: number, volume = 0.16) => {
    tone(pitch, pitch * 0.999, 1.1, volume, delay, "sine");
    tone(pitch * 2.4, pitch * 2.39, 0.5, volume * 0.35, delay, "sine");
  };
  /** A horn with a hand in it. */
  const brass = (from: number, to: number, seconds: number, volume: number, delay = 0) => {
    tone(from, to, seconds, volume, delay, "triangle");
    tone(from * 2, to * 2, seconds * 0.7, volume * 0.4, delay, "triangle");
    tone(from * 3.01, to * 3, seconds * 0.4, volume * 0.2, delay, "triangle");
  };
  switch (cue) {
    case "space":
      return strike(1500, 1.05);
    case "enter":
      // The carriage runs back over its ratchet, and the bell rings.
      for (let i = 0; i < 6; i++) tick(2300 + i * 130, 1.1, i * 0.026);
      strike(1800, 0.9, 0.165);
      return bell(2093, 0.02, 0.1);
    case "delete":
      tick(2900, 1.5);
      return tick(1700, 1.7, 0.045);
    case "save":
      strike(1400, 1.2);
      bell(1568, 0.07);
      return bell(2093, 0.2, 0.12);
    case "run":
      strike(1300, 1);
      brass(196, 294, 0.5, 0.26, 0.04);
      return hiss(700, 4200, 1.1, 0.34, 0.08);
    case "clear":
      brass(294, 165, 0.45, 0.2);
      return hiss(3800, 600, 0.8, 0.28);
    case "press":
      // Tick, tock
      tick(2700, 1.7);
      return tick(1900, 1.4, 0.09);
    case "clank":
      tick(1500, 2, 0);
      tone(523 * vary(0.1), 515, 0.3, 0.14, 0, "triangle");
      tone(1409 * vary(0.1), 1400, 0.22, 0.07, 0, "sine");
      return tone(2237, 2230, 0.12, 0.04, 0, "sine");
    default:
      return strike(2400, 0.95);
  }
}

function ukiyoe({ tone, tick, hiss }: Kit, cue: Cue) {
  /** Two small blocks of hard wood. */
  const clack = (pitch: number, volume: number, delay = 0) => {
    tick(pitch * 2.2, 1.5 * volume, delay);
    tone(pitch, pitch * 0.93, 0.075, 0.3 * volume, delay, "sine");
    tone(pitch * 2.71, pitch * 2.6, 0.035, 0.1 * volume, delay, "sine");
  };
  /** The bamboo pipe of a garden fountain, tipping back onto its stone. */
  const bamboo = (volume: number, delay = 0) => {
    tick(1100, 1.9 * volume, delay);
    tone(415, 372, 0.24, 0.36 * volume, delay, "sine");
    tone(905, 840, 0.12, 0.16 * volume, delay, "sine");
    tone(400, 366, 0.2, 0.07 * volume, delay + 0.17, "sine");
  };
  const koto = (pitch: number, volume: number, delay: number, seconds = 1.2) => {
    tick(pitch * 3, 0.5 * volume, delay);
    tone(pitch * 1.012, pitch, seconds, 0.2 * volume, delay, "triangle");
    tone(pitch * 2.003, pitch * 2, seconds * 0.55, 0.09 * volume, delay, "sine");
    tone(pitch * 3.01, pitch * 3, seconds * 0.3, 0.05 * volume, delay, "sine");
  };
  const chime = (pitch: number, delay: number) => {
    tone(pitch, pitch * 0.999, 1.5, 0.09, delay, "sine");
    tone(pitch * 2.74, pitch * 2.73, 0.6, 0.03, delay, "sine");
  };
  switch (cue) {
    case "space":
      return clack(430 * vary(0.04), 1.6);
    case "enter":
      hiss(1500, 700, 0.16, 0.08);
      return bamboo(1, 0.06);
    case "delete":
      hiss(3400, 1700, 0.08, 0.16);
      return clack(880, 0.55, 0.02);
    case "save":
      // A hand drawn across the strings
      [587.3, 622.3, 784, 880, 1174.7].forEach((pitch, i) => koto(pitch, 0.85, i * 0.075));
      return chime(2349.3, 0.42);
    case "run":
      bamboo(1);
      [293.7, 440, 587.3, 784, 880].forEach((pitch, i) => koto(pitch, 0.85, 0.16 + i * 0.065));
      return chime(1760, 0.55);
    case "clear":
      // A paper door slides shut.
      hiss(700, 2600, 0.42, 0.22);
      clack(360, 0.9, 0.38);
      return [880, 622.3, 440].forEach((pitch, i) => koto(pitch, 0.6, 0.06 + i * 0.1, 0.8));
    case "press":
      hiss(2600, 1300, 0.13, 0.11);
      return clack(560 * vary(0.04), 0.8, 0.07);
    case "wave":
      hiss(180, 800, 4.5, 0.4);
      hiss(500, 2600, 3.5, 0.16, 1.2);
      return hiss(3000, 500, 5, 0.13, 4);
    default:
      return clack(pick([620, 690, 760, 830]) * vary(0.03), 1.4);
  }
}

function blueprint({ tone, tick, hiss }: Kit, cue: Cue) {
  const beep = (pitch: number, delay: number, seconds = 0.08, volume = 0.16) => {
    tone(pitch, pitch * 0.9995, seconds, volume, delay, "sine");
    tone(pitch * 2, pitch * 1.999, seconds * 0.6, volume * 0.2, delay, "sine");
  };
  /** A steel ruler let go at the edge of a desk. */
  const snap = (volume: number, delay = 0) => {
    tick(3300, 2.1 * volume, delay);
    tone(560, 190, 0.05, 0.24 * volume, delay, "triangle");
    tick(1900, 1.1 * volume, delay + 0.03);
  };
  switch (cue) {
    case "space":
      tick(1700, 1.9);
      return tone(320, 230, 0.06, 0.32, 0, "triangle");
    case "enter":
      // The pencil rules a line, and the ruler is put down.
      hiss(3000, 5200, 0.14, 0.2);
      snap(0.8, 0.13);
      return beep(1760, 0.15, 0.07, 0.07);
    case "delete":
      hiss(1300, 900, 0.07, 0.34);
      return hiss(900, 1400, 0.07, 0.28, 0.07);
    case "save":
      tick(3800, 1.4);
      beep(1046.5, 0.02);
      beep(1568, 0.12);
      return beep(2093, 0.22, 0.7, 0.13);
    case "run":
      snap(0.9);
      [784, 987.8, 1174.7].forEach((pitch, i) => beep(pitch, 0.08 + i * 0.09));
      return beep(1568, 0.35, 0.6, 0.15);
    case "clear":
      // The sheet comes off the board.
      hiss(1200, 4200, 0.3, 0.24);
      return [1568, 1174.7, 784].forEach((pitch, i) => beep(pitch, 0.1 + i * 0.09, 0.07, 0.11));
    case "press":
      return snap(0.85);
    case "twang":
      for (let i = 0; i < 7; i++) tick(1500 - i * 60, 1.5 * 0.78 ** i, i * (0.052 - i * 0.003));
      return tone(196, 189, 0.5, 0.26, 0, "triangle");
    default:
      // A mechanical pencil: its click, its catch, and the lead on the paper
      tick(4300 * vary(), 1.5);
      tick(2500 * vary(), 1, 0.022);
      return hiss(5200 * vary(), 3900, 0.05, 0.12, 0.01);
  }
}

export const SYNTHS: Partial<Record<ThemeId, (kit: Kit, cue: Cue) => void>> = { glacial, gameboy, steampunk, ukiyoe, blueprint };
