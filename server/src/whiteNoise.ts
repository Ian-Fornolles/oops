import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RawData, WebSocket } from "ws";
import { CLOSE_BLOCKED, CLOSE_ROOM_FULL } from "../../shared/protocol.ts";
import {
  DEFAULT_TAG, MAX_SCORES, MAX_TAG, RUN_SPEED, STEP_RUN, stepsAt,
  type FromWhiteNoise, type Orb, type Score, type ToWhiteNoise,
} from "../../shared/whiteNoise.ts";

const TICK_MS = 100;
const MAX_PLAYERS = 40;
const MAX_MESSAGE_BYTES = 32 * 1024;
const MAX_MESSAGES_PER_SECOND = 60;
const MAX_BACKLOG_BYTES = 256 * 1024;
const RESUME_FOR_MS = 10 * 60_000;
/** A little over running speed, so that an uneven connection costs nobody their score. */
const STEPS_PER_MS = ((RUN_SPEED / STEP_RUN) * 1.1) / 1000;
const SLACK_STEPS = 30;

interface Run {
  /** The deepest the player can really have come, whatever their browser says. Not rounded, or runners would lose a little each time. */
  steps: number;
  checkedAt: number;
}

interface Player {
  ws: WebSocket;
  orb: Orb;
  run: Run;
  resume: string;
}

interface Options {
  file: string;
  seal(text: string): string;
  isBlocked(email: string): boolean;
}

const clean = (name: unknown) =>
  (typeof name === "string" ? name.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, MAX_TAG).trim() : "") || DEFAULT_TAG;

/** The one hidden world that everybody shares, and its high scores. No email address is kept or sent. */
export class WhiteNoise {
  private readonly options: Options;
  private readonly players = new Map<string, Player>();
  private readonly dropped = new Map<string, Run>();
  private readonly ticker: NodeJS.Timeout;
  private connections = 0;
  private changed = false;
  private scores: Score[] = [];
  private saving: Promise<void> = Promise.resolve();

  constructor(options: Options) {
    this.options = options;
    try {
      this.scores = this.best(JSON.parse(readFileSync(options.file, "utf8")) as Score[]);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") console.error("Could not read the high scores:", err);
    }
    this.ticker = setInterval(() => this.tick(), TICK_MS);
    this.ticker.unref();
  }

  connect(ws: WebSocket, email: string | null) {
    if (this.connections >= MAX_PLAYERS) return ws.close(CLOSE_ROOM_FULL, "Full");
    this.connections++;
    let player: Player | null = null;
    let finished: Run | null = null;
    let second = 0;
    let messages = 0;

    const leave = () => {
      if (!player) return;
      this.players.delete(player.orb.id);
      this.changed = true;
      player = null;
    };
    const handle = (message: ToWhiteNoise) => {
      switch (message.type) {
        case "join": {
          if (player || finished) return;
          if (Array.isArray(message.scores)) this.restore(message.scores);
          const old = typeof message.resume === "string" ? this.dropped.get(message.resume) : undefined;
          if (old) this.dropped.delete(message.resume!);
          const resume = randomBytes(16).toString("hex");
          const orb = { id: randomBytes(6).toString("hex"), name: clean(message.name), x: 0, z: 0 };
          player = { ws, orb, resume, run: old ?? { steps: 0, checkedAt: Date.now() } };
          this.players.set(orb.id, player);
          this.changed = true;
          return send(ws, { type: "welcome", id: orb.id, resume, scores: this.scores });
        }
        case "move": {
          if (!player || !Number.isFinite(message.x) || !Number.isFinite(message.z)) return;
          const { orb, run } = player;
          orb.x = Math.max(-8, Math.min(8, message.x));
          orb.z = Math.min(8, message.z);
          const now = Date.now();
          const possible = run.steps + (now - run.checkedAt) * STEPS_PER_MS;
          const claimed = stepsAt(orb.z);
          // The clock starts again at every new depth, and time spent standing still does not add up.
          if (claimed > run.steps) run.steps = Math.min(claimed, possible + (run.steps ? 0 : SLACK_STEPS));
          run.checkedAt = now;
          this.changed = true;
          return;
        }
        case "finish": {
          if (!player) return;
          finished = { ...player.run, steps: Math.floor(player.run.steps) };
          leave();
          return send(ws, { type: "finished", steps: finished.steps });
        }
        case "record": {
          if (!finished || finished.steps < 1) return;
          const unsealed = { name: clean(message.name), steps: finished.steps, at: Date.now() };
          const score = { ...unsealed, seal: this.sealOf(unsealed) };
          finished = { steps: 0, checkedAt: 0 }; // once per run
          this.keep([...this.scores, score]);
          const place = this.scores.findIndex((other) => other.seal === score.seal) + 1;
          return send(ws, { type: "scores", scores: this.scores, place: place || null });
        }
      }
    };

    ws.on("message", (data: RawData) => {
      if (email && this.options.isBlocked(email)) return ws.close(CLOSE_BLOCKED, "Blocked");
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) [second, messages] = [now, 0];
      const text = data.toString();
      if (++messages > MAX_MESSAGES_PER_SECOND || text.length > MAX_MESSAGE_BYTES) return ws.close(1008, "Too much");
      let message: unknown;
      try {
        message = JSON.parse(text);
      } catch {
        return ws.close(1003, "Not JSON");
      }
      if (message && typeof message === "object") handle(message as ToWhiteNoise);
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      this.connections--;
      if (player) {
        const { resume, run } = player;
        this.dropped.set(resume, run);
        setTimeout(() => this.dropped.delete(resume), RESUME_FOR_MS).unref();
      }
      leave();
    });
  }

  async close() {
    clearInterval(this.ticker);
    await this.saving;
  }

  private tick() {
    if (!this.changed) return;
    this.changed = false;
    const orbs = [...this.players.values()].map(({ orb }) => ({ ...orb, x: round(orb.x), z: round(orb.z) }));
    const text = JSON.stringify({ type: "orbs", orbs } satisfies FromWhiteNoise);
    for (const { ws } of this.players.values()) if (ws.readyState === ws.OPEN && ws.bufferedAmount < MAX_BACKLOG_BYTES) ws.send(text);
  }

  private sealOf = ({ name, steps, at }: Omit<Score, "seal">) => this.options.seal(`white-noise:${JSON.stringify([name, steps, at])}`);

  /** Takes back scores this server once signed, from a browser that still has them. */
  private restore(offered: Score[]) {
    const real = offered.slice(0, MAX_SCORES).filter((score) => {
      if (!score || typeof score.name !== "string" || !Number.isInteger(score.steps) || !Number.isInteger(score.at)) return false;
      return score.seal === this.sealOf(score) && !this.scores.some((known) => known.seal === score.seal);
    });
    if (real.length) this.keep([...this.scores, ...real.map(({ name, steps, at, seal }) => ({ name, steps, at, seal }))]);
  }

  private best = (scores: Score[]) => [...scores].sort((a, b) => b.steps - a.steps || a.at - b.at).slice(0, MAX_SCORES);

  private keep(scores: Score[]) {
    this.scores = this.best(scores);
    const { file } = this.options;
    const text = JSON.stringify(this.scores);
    // Chained, so two saves never write the same temp file at once.
    this.saving = this.saving.then(async () => {
      try {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(`${file}.tmp`, text);
        await rename(`${file}.tmp`, file);
      } catch (err) {
        console.error("Could not save the high scores:", err);
      }
    });
  }
}

const round = (value: number) => Math.round(value * 100) / 100;

function send(ws: WebSocket, message: FromWhiteNoise) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
}
