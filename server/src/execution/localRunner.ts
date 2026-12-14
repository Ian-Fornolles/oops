import { spawn, type ChildProcess } from "node:child_process";
import { chown, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import type { Limits } from "../config.ts";
import { supervise } from "./supervise.ts";
import type { CompileResult, CompiledProgram, SandboxRunner, SourceFile } from "./types.ts";

/**
 * Runs javac/java directly on this machine, with time, output and heap limits.
 *
 * NOT a sandbox: programs have the server user's file and network access. It
 * exists so the IDE can be developed without Docker, among people you trust.
 *
 * With `user` set (the "container" runner), programs run as that restricted
 * user. They then cannot read the server's memory, environment or saved rooms,
 * but still share its container and network. That is only acceptable when the
 * whole container is disposable and holds nothing else.
 */
export class LocalRunner implements SandboxRunner {
  readonly name: string;
  readonly isolated = false;
  private readonly limits: Limits;
  private readonly user: number | null;

  constructor(limits: Limits, user: number | null = null) {
    this.limits = limits;
    this.user = user;
    this.name = user === null ? "local" : "container";
  }

  async check(): Promise<string | null> {
    if (this.user !== null && (process.platform !== "linux" || process.getuid?.() !== 0)) {
      return "Java is turned off: the container runner must start as root on Linux so it can switch to a restricted user.";
    }
    const found = await new Promise<boolean>((resolve) => {
      const probe = spawn("javac", ["-version"], { stdio: "ignore", windowsHide: true });
      probe.on("error", () => resolve(false));
      probe.on("close", (code) => resolve(code === 0));
    });
    return found ? null : "No JDK found. Install a JDK and make sure javac is on the server's PATH.";
  }

  async compile(files: SourceFile[], signal: AbortSignal): Promise<CompileResult> {
    const root = await mkdtemp(path.join(tmpdir(), "collab-java-"));
    const src = path.join(root, "src");
    const out = path.join(root, "out");
    const dispose = async () => {
      await this.killStrays();
      // Windows can hold a lock briefly after a process is killed.
      await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }).catch((err) =>
        console.warn(`Could not remove ${root}: ${err.message}`),
      );
    };

    let program: CompiledProgram | null = null;
    try {
      await mkdir(out);
      if (this.user !== null) for (const dir of [root, out]) await chown(dir, this.user, this.user);
      for (const file of files) {
        const target = path.join(src, file.path);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, file.content);
      }

      let diagnostics = "";
      const decoder = new StringDecoder("utf8");
      const collect = (chunk: Buffer) => void (diagnostics += decoder.write(chunk));
      const proc = supervise({
        ...this.command("javac", [
          `-J-Xmx${Math.min(256, this.limits.memoryMb)}m`, "-J-XX:+UseSerialGC", "-J-XX:TieredStopAtLevel=1", "-J-Dstdout.encoding=UTF-8", "-J-Dstderr.encoding=UTF-8",
          "-encoding", "UTF-8", "-proc:none", "-d", out, ...files.map((f) => f.path),
        ]),
        cwd: src,
        env: minimalEnv(),
        timeoutMs: this.limits.compileTimeoutMs,
        maxOutputBytes: this.limits.maxOutputBytes,
        onStdout: collect,
        onStderr: collect,
        kill: this.kill,
      });
      const exit = await withAbort(proc, signal);
      if (exit.reason === "exit" && exit.exitCode === 0) program = this.program(root, out, dispose);
      return { exit, diagnostics, program };
    } finally {
      if (!program) await dispose();
    }
  }

  private program(root: string, out: string, dispose: () => Promise<void>): CompiledProgram {
    return {
      dispose,
      run: (mainClass, onOutput) => {
        const stdout = new StringDecoder("utf8");
        const stderr = new StringDecoder("utf8");
        const proc = supervise({
          ...this.command("java", [...javaFlags(this.limits.memoryMb), "-cp", out, mainClass]),
          cwd: root,
          env: minimalEnv(),
          timeoutMs: this.limits.runTimeoutMs,
          maxOutputBytes: this.limits.maxOutputBytes,
          onStdout: (chunk) => onOutput("stdout", stdout.write(chunk)),
          onStderr: (chunk) => onOutput("stderr", stderr.write(chunk)),
          kill: this.kill,
        });
        return {
          done: proc.done,
          stop: proc.stop,
          writeStdin: (text) => void proc.stdin.write(text),
          closeStdin: () => void proc.stdin.end(),
        };
      },
    };
  }

  private command(name: string, args: string[]): { command: string; args: string[]; user?: number } {
    if (this.user === null) return { command: name, args };
    // Caps on processes and threads, file size (KB), open files and core dumps.
    const script = 'ulimit -u 128 -f 65536 -n 512 -c 0 && exec "$@"';
    return { command: "bash", args: ["-c", script, "sandbox", name, ...args], user: this.user };
  }

  private kill = (child: ChildProcess) => {
    killTree(child);
    void this.killStrays();
  };

  /** Ends anything a program left running, even if it detached itself. Harmless when there is nothing. */
  private async killStrays() {
    const { user } = this;
    if (user === null) return;
    await new Promise<void>((resolve) => {
      // As that user, -1 means every process the user owns and nothing else.
      const killer = spawn("bash", ["-c", "kill -KILL -1"], { uid: user, gid: user, stdio: "ignore" });
      killer.on("error", () => resolve());
      killer.on("close", () => resolve());
    });
  }
}

/** JVM flags shared by both runners. The heap leaves room for JVM overhead inside the memory limit. */
export function javaFlags(memoryMb: number): string[] {
  return [
    `-Xmx${Math.floor(memoryMb * 0.6)}m`, "-Xss1m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:-UsePerfData",
    "-Dfile.encoding=UTF-8", "-Dstdin.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8",
  ];
}

export async function withAbort<T>(proc: { done: Promise<T>; stop(): void }, signal: AbortSignal): Promise<T> {
  if (signal.aborted) proc.stop();
  signal.addEventListener("abort", proc.stop, { once: true });
  try {
    return await proc.done;
  } finally {
    signal.removeEventListener("abort", proc.stop);
  }
}

/** Keeps the server's own environment (which may hold secrets) away from user code. */
function minimalEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of ["PATH", "Path", "SystemRoot", "TEMP", "TMP", "JAVA_HOME"]) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

function killTree(child: ChildProcess) {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true })
      .on("error", () => child.kill());
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
}
