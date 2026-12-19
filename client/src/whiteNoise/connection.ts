import { CLOSE_BLOCKED, CLOSE_ROOM_FULL } from "../../../shared/protocol.ts";
import { WHITE_NOISE_PATH, type FromWhiteNoise, type Orb, type Score, type ToWhiteNoise } from "../../../shared/whiteNoise.ts";

const SCORES = "oops.whiteNoise.scores";
const SEND_EVERY_MS = 100;

/** This browser's copy of the high scores, which refills a server that lost its disk. */
export function savedScores(): Score[] {
  try {
    const scores: unknown = JSON.parse(localStorage.getItem(SCORES) ?? "[]");
    return Array.isArray(scores) ? (scores as Score[]) : [];
  } catch {
    return [];
  }
}

interface Events {
  onOrbs(orbs: Orb[]): void;
  onScores(scores: Score[]): void;
  /** Null when connected, else why other people cannot be seen. */
  onStatus(problem: string | null): void;
}

/** The line to the other players. It reconnects by itself; without it, you explore alone. */
export class Connection {
  private readonly name: string;
  private readonly events: Events;
  private ws: WebSocket | null = null;
  private id: string | null = null;
  private resume: string | null = null;
  private timer = 0;
  private attempts = 0;
  private closed = false;
  private finishing = false;
  private sentAt = 0;
  private lastSent = "";
  private latest: ToWhiteNoise | null = null;
  private waiting: ((message: FromWhiteNoise | null) => void) | null = null;

  constructor(name: string, events: Events) {
    this.name = name;
    this.events = events;
    this.open();
  }

  /** Call as often as you like. */
  move(x: number, z: number) {
    if (!this.finishing) this.latest = { type: "move", x: +x.toFixed(2), z: +z.toFixed(2) };
    const now = performance.now();
    if (!this.id || this.finishing || now - this.sentAt < SEND_EVERY_MS) return;
    const text = JSON.stringify(this.latest);
    if (text === this.lastSent) return;
    this.lastSent = text;
    this.sentAt = now;
    this.ws?.send(text);
  }

  /** Leaves the world. The steps the server counted, or null if it cannot be reached. */
  async finish(): Promise<number | null> {
    this.finishing = true;
    if (this.id && this.latest && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(this.latest)); // the very last steps
    const reply = await this.ask({ type: "finish" });
    return reply?.type === "finished" ? reply.steps : null;
  }

  async record(name: string): Promise<{ scores: Score[]; place: number | null } | null> {
    const reply = await this.ask({ type: "record", name });
    return reply?.type === "scores" ? reply : null;
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.ws?.close();
  }

  private ask(message: ToWhiteNoise): Promise<FromWhiteNoise | null> {
    if (!this.id || this.ws?.readyState !== WebSocket.OPEN) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.waiting?.(null), 6000);
      this.waiting = (reply) => {
        clearTimeout(timer);
        this.waiting = null;
        resolve(reply);
      };
      this.ws!.send(JSON.stringify(message));
    });
  }

  private open() {
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${WHITE_NOISE_PATH}`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.closed) return ws.close();
      ws.send(JSON.stringify({ type: "join", name: this.name, resume: this.resume, scores: savedScores() } satisfies ToWhiteNoise));
    };
    ws.onmessage = ({ data }) => {
      if (this.closed) return;
      const message = JSON.parse(String(data)) as FromWhiteNoise;
      if (message.type === "welcome") {
        this.id = message.id;
        this.resume = message.resume;
        this.attempts = 0;
        this.lastSent = "";
        this.events.onStatus(null);
      }
      if (message.type === "orbs") this.events.onOrbs(message.orbs.filter((orb) => orb.id !== this.id));
      if (message.type === "welcome" || message.type === "scores") {
        localStorage.setItem(SCORES, JSON.stringify(message.scores));
        this.events.onScores(message.scores);
      }
      if (message.type === "finished" || message.type === "scores") this.waiting?.(message);
    };
    ws.onclose = ({ code }) => {
      this.id = null;
      this.waiting?.(null);
      if (this.closed) return;
      this.events.onOrbs([]);
      if (code === CLOSE_BLOCKED) return this.events.onStatus("An admin has blocked your account, so you are alone here.");
      if (code === CLOSE_ROOM_FULL) return this.events.onStatus("Too many people are here already, so you are exploring alone.");
      if (this.finishing) return;
      this.events.onStatus("Not connected. Trying again…");
      this.timer = window.setTimeout(() => this.open(), Math.min(10_000, 1000 * 2 ** this.attempts++));
    };
  }
}
