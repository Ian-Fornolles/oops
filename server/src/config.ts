import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer, got "${raw}"`);
  return value;
}

const runnerArg = process.argv.find((a) => a.startsWith("--runner="))?.slice("--runner=".length);
const runner = runnerArg ?? process.env.SANDBOX_RUNNER ?? "docker";
if (runner !== "docker" && runner !== "local" && runner !== "container") {
  throw new Error(`Unknown sandbox runner "${runner}" (use docker, container or local)`);
}

// Not PORT: in development Vite and this server share an environment.
const port = int("SERVER_PORT", 3001);
// Nearest package.json upwards, so this works from both src/ and dist/.
let serverDir = path.dirname(fileURLToPath(import.meta.url));
while (!existsSync(path.join(serverDir, "package.json"))) serverDir = path.dirname(serverDir);

export const config = {
  port,
  // Loopback by default: exposing a code-execution service is a deliberate step.
  host: process.env.HOST ?? "127.0.0.1",
  production: process.env.NODE_ENV === "production",
  /** Exact origins allowed to open a WebSocket. Stops other websites from driving a local server. */
  allowedOrigins: (
    process.env.ALLOWED_ORIGINS ??
    process.env.RENDER_EXTERNAL_URL ?? // set by Render to the site's public address
    [5173, port].flatMap((p) => [`http://oops.localhost:${p}`, `http://localhost:${p}`, `http://127.0.0.1:${p}`]).join(",")
  )
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean),
  /** When set, creating a room needs this code. Joining one needs only its link. */
  roomCode: process.env.ROOM_CODE || null,
  /** When set, everyone signs in with Google before entering. */
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null,
  /** Accounts that may see the email addresses of the people in a room. */
  adminEmails: (process.env.ADMIN_EMAILS ?? "").split(",").map((email) => email.trim()).filter(Boolean),
  /** Accounts that may never enter. Unlike blocks made on the page, these survive the server losing its disk. */
  blockedEmails: (process.env.BLOCKED_EMAILS ?? "").split(",").map((email) => email.trim()).filter(Boolean),
  /** Signs sign-in cookies. Never ROOM_CODE: people who know that could then pose as an admin. */
  sessionSecret: process.env.SESSION_SECRET || null,
  /** Number of reverse proxies in front, so rate limits see real client addresses. */
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  dataDir: path.resolve(process.env.DATA_DIR ?? path.join(serverDir, "data")),
  clientDir: path.resolve(process.env.CLIENT_DIR ?? path.join(serverDir, "../client/dist")),

  runner: runner as "docker" | "container" | "local",
  javaImage: process.env.JAVA_IMAGE ?? "eclipse-temurin:21-jdk",
  /** Optional OCI runtime such as runsc (gVisor). */
  dockerRuntime: process.env.SANDBOX_RUNTIME || null,

  limits: {
    compileTimeoutMs: int("COMPILE_TIMEOUT_MS", 20_000),
    runTimeoutMs: int("RUN_TIMEOUT_MS", 60_000),
    memoryMb: int("SANDBOX_MEMORY_MB", 256),
    cpus: Number(process.env.SANDBOX_CPUS ?? 1),
    pids: int("SANDBOX_PIDS", 128),
    maxOutputBytes: int("MAX_OUTPUT_BYTES", 512 * 1024),
    // The container runner cleans up by killing everything its one user owns, so runs must not overlap.
    maxConcurrentRuns: runner === "container" ? 1 : int("MAX_CONCURRENT_RUNS", 4),
  },
  rooms: {
    maxClients: int("MAX_CLIENTS_PER_ROOM", 20),
    maxFiles: int("MAX_FILES_PER_ROOM", 200),
    maxSourceBytes: int("MAX_SOURCE_BYTES", 2 * 1024 * 1024),
    /** Encoded Yjs state, which includes deletion history. */
    maxDocBytes: int("MAX_DOC_BYTES", 10 * 1024 * 1024),
  },
};

export type Limits = typeof config.limits;
