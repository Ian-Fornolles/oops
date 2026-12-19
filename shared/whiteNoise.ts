/** White Noise, the hidden world: what the browser and the server must agree on. Distances are in metres. */

export const WHITE_NOISE_PATH = "/ws/white-noise";

/** The stairs lead north, towards smaller z, from the end of the landing outside the front door. */
export const STAIRS_START = -5.2;
export const STEP_RUN = 0.32;
export const STEP_RISE = 0.18;
export const STAIRS_HALF_WIDTH = 1.3;

export const WALK_SPEED = 3.2;
export const RUN_SPEED = 6.4;

/** How many steps below the house someone standing at `z` is. */
export const stepsAt = (z: number) => (z >= STAIRS_START ? 0 : Math.floor((STAIRS_START - z) / STEP_RUN) + 1);
export const floorAt = (z: number) => -stepsAt(z) * STEP_RISE;
export const metres = (steps: number) => (steps * STEP_RISE).toFixed(1);

export const MAX_TAG = 24;
export const DEFAULT_TAG = "Guest";

/** Other people learn only this about a player. */
export interface Orb {
  /** New for every visit, so it says nothing about the account. */
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface Score {
  name: string;
  steps: number;
  /** Milliseconds since 1970. */
  at: number;
  /** The server's signature. Lets browsers give scores back to a server that lost its disk. */
  seal: string;
}
export const MAX_SCORES = 25;

export type ToWhiteNoise =
  | { type: "join"; name: string; /** From the last welcome, after a dropped connection. */ resume: string | null; scores: Score[] }
  | { type: "move"; x: number; z: number }
  /** Leaves the world. The server answers with "finished". */
  | { type: "finish" }
  /** After "finish", and only if the player wants to. */
  | { type: "record"; name: string };

export type FromWhiteNoise =
  | { type: "welcome"; id: string; resume: string; scores: Score[] }
  | { type: "orbs"; orbs: Orb[] }
  | { type: "finished"; steps: number }
  | { type: "scores"; scores: Score[]; /** The player's own new score, if it made the list. */ place: number | null };
