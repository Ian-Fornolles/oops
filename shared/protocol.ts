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
export const CLOSE_BLOCKED = 4004;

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

/** Someone who signed in with Google. */
export interface Account {
  email: string;
  /** Their name at Google, or "". */
  name: string;
  isAdmin: boolean;
}

/** GET /api/config: what a browser needs to know before it can enter. */
export interface SiteConfig {
  needsRoomCode: boolean;
  /** Set when visitors must sign in with Google. */
  googleClientId: string | null;
  account: Account | null;
}

/** One person who was in the room during the last week. Sent to admins only. */
export interface Visitor {
  email: string;
  /** The display name they use in the room. */
  name: string;
  /** Start of their latest visit, in milliseconds since 1970. */
  enteredAt: number;
  /** Null while they are here. */
  leftAt: number | null;
  isAdmin: boolean;
}

/** An account that may not enter any room. Sent to admins only. */
export interface BlockedAccount {
  email: string;
  /** Set in the server's settings, so it cannot be undone from the page. */
  isPermanent: boolean;
}

export type ClientControl =
  | { type: "run"; mainClass: string; backupId?: string }
  | { type: "stop" }
  | { type: "stdin"; text: string }
  | { type: "eof" }
  | { type: "clear" }
  /** Admins only. */
  | { type: "block" | "unblock"; email: string }
  | { type: "theme"; theme: string };

export type ServerControl =
  | { type: "hello"; runner: RunnerInfo; status: RunStatus; console: ConsoleEntry[]; problems: Problem[] }
  | { type: "console"; entries: ConsoleEntry[] }
  | { type: "status"; status: RunStatus }
  | { type: "problems"; problems: Problem[] }
  | { type: "clear" }
  | { type: "visitors"; visitors: Visitor[]; blocked: BlockedAccount[] }
  /** An admin changed the look of everyone's page. */
  | { type: "theme"; theme: string }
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
