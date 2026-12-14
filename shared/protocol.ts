/**
 * Wire protocol shared by server and client.
 *
 * Every WebSocket frame is binary and starts with a varuint message type:
 *   SYNC       y-protocols/sync payload (Yjs document: file tree + file contents)
 *   AWARENESS  y-protocols/awareness payload (names, colours, cursors; ephemeral)
 *   CONTROL    a JSON string, one of the messages below (runs + console)
 */
export const MSG_SYNC = 0;
export const MSG_AWARENESS = 1;
export const MSG_CONTROL = 2;

/** Close codes after which the client must not reconnect. */
export const CLOSE_ROOM_FULL = 4001;
export const CLOSE_ROOM_TOO_LARGE = 4002;
export const CLOSE_PROTOCOL_ERROR = 4003;

export type ConsoleStream = "stdout" | "stderr" | "stdin" | "system";

export interface ConsoleEntry {
  stream: ConsoleStream;
  text: string;
}

export interface Problem {
  path: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
}

export type OutcomeKind =
  | "success"
  | "compile-error"
  | "runtime-error"
  | "timeout"
  | "memory"
  | "output-limit"
  | "stopped"
  | "sandbox-error";

export interface RunOutcome {
  kind: OutcomeKind;
  exitCode: number | null;
  durationMs: number;
}

/** A copy of every file, stored whole in the Yjs document's "backups" map and never edited. */
export interface Backup {
  name: string;
  by: string;
  /** Milliseconds since 1970. */
  at: number;
  files: { path: string; content: string }[];
  /** Saves replace their oldest; without a kind it is a named backup, kept until deleted. */
  kind?: "save" | "auto";
}

/** Named backups only. */
export const MAX_BACKUPS = 20;

export interface RunStatus {
  phase: "idle" | "queued" | "compiling" | "running";
  mainClass: string | null;
  /** Name of the backup being run, or null for the live files. */
  backup: string | null;
  startedBy: string | null;
  /** Result of the most recent run; null before the first run. */
  outcome: RunOutcome | null;
}

export interface RunnerInfo {
  name: string;
  /** False for the local JDK runner, which is not a security boundary. */
  isolated: boolean;
}

export type ClientControl =
  | { type: "run"; mainClass: string; backupId?: string }
  | { type: "stop" }
  | { type: "stdin"; text: string }
  | { type: "eof" }
  | { type: "clear" };

export type ServerControl =
  | { type: "hello"; runner: RunnerInfo; status: RunStatus; console: ConsoleEntry[]; problems: Problem[] }
  | { type: "console"; entries: ConsoleEntry[] }
  | { type: "status"; status: RunStatus }
  | { type: "problems"; problems: Problem[] }
  | { type: "clear" }
  | { type: "ping" }
  | { type: "notice"; message: string };

/** Presence state each client publishes through awareness. */
export interface Presence {
  user: { name: string; color: string };
  /** File id of the tab in front. */
  fileId: string | null;
  /** Yjs relative positions, so cursors stay put while others type. */
  selection: { fileId: string; anchor: unknown; head: unknown } | null;
}
