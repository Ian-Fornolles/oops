import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { ExitInfo, StopReason } from "./types.ts";

export interface SuperviseOptions {
  command: string;
  args: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Run as this user and group id. Requires root. */
  user?: number;
  timeoutMs: number;
  /** Combined stdout + stderr budget; the process is killed when it is spent. */
  maxOutputBytes: number;
  onStdout(chunk: Buffer): void;
  onStderr(chunk: Buffer): void;
  /** Must end the process and everything it started. */
  kill(child: ChildProcessWithoutNullStreams): void;
}

export interface Supervised {
  done: Promise<ExitInfo>;
  stdin: NodeJS.WritableStream;
  stop(): void;
}

/** Spawns a process and guarantees it ends: by itself, on timeout, on output flood, or on stop(). */
export function supervise(opts: SuperviseOptions): Supervised {
  const child = spawn(opts.command, opts.args, {
    cwd: opts.cwd,
    env: opts.env,
    uid: opts.user,
    gid: opts.user,
    stdio: "pipe",
    windowsHide: true,
    // Own process group on POSIX, so the whole tree can be signalled.
    detached: process.platform !== "win32",
  });

  let reason: StopReason = "exit";
  let remaining = opts.maxOutputBytes;
  let finished = false;

  const end = (why: StopReason) => {
    if (finished || reason !== "exit") return;
    reason = why;
    opts.kill(child);
  };
  const timer = setTimeout(() => end("timeout"), opts.timeoutMs);

  const pump = (deliver: (chunk: Buffer) => void) => (chunk: Buffer) => {
    if (remaining <= 0) return;
    deliver(chunk.length > remaining ? chunk.subarray(0, remaining) : chunk);
    remaining -= chunk.length;
    if (remaining <= 0) end("output-limit");
  };
  child.stdout.on("data", pump(opts.onStdout));
  child.stderr.on("data", pump(opts.onStderr));
  // The program may exit without reading its input; EPIPE is not an error here.
  child.stdin.on("error", () => {});

  const done = new Promise<ExitInfo>((resolve) => {
    const finish = (info: ExitInfo) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve(info);
    };
    child.on("error", (err) => finish({ reason: "spawn-error", exitCode: null, error: err.message }));
    child.on("close", (code) => finish({ reason, exitCode: code }));
  });

  return { done, stdin: child.stdin, stop: () => end("stopped") };
}
