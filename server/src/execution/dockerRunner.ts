import { execFile, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { StringDecoder } from "node:string_decoder";
import { promisify } from "node:util";
import { pack } from "tar-stream";
import type { Limits } from "../config.ts";
import { javaFlags, withAbort } from "./localRunner.ts";
import { supervise } from "./supervise.ts";
import type { CompileResult, CompiledProgram, ExitInfo, SandboxRunner, SourceFile } from "./types.ts";

const exec = promisify(execFile);
const MAX_CLASSES_BYTES = 32 * 1024 * 1024;

// Sources arrive as a tar on stdin; classes leave as a tar on stdout. With no
// bind mounts, nothing on the host is ever visible to the container, and the
// Docker daemon may be on another machine.
const COMPILE_SCRIPT = `
set -e
mkdir src out
tar -xf - -C src
cd src
timeout --foreground -s KILL "$1" javac -J-Xmx160m -J-XX:+UseSerialGC -J-XX:TieredStopAtLevel=1 \
  -encoding UTF-8 -proc:none -d ../out "\${@:2}" >&2
tar -cf - -C ../out .
`;

// stdin carries exactly $1 bytes of class tar, then the program's own input.
const RUN_SCRIPT = `
set -e
mkdir out
head -c "$1" > classes.tar
tar -xf classes.tar -C out
rm classes.tar
exec timeout --foreground -s KILL "$2" java "\${@:3}"
`;

export interface DockerOptions {
  image: string;
  runtime: string | null;
  limits: Limits;
}

/** The full `docker run` argument list. Exported so tests can pin the hardening flags. */
export function dockerRunArgs(opts: DockerOptions, name: string, script: string, scriptArgs: string[]): string[] {
  const { limits } = opts;
  return [
    "run", "--rm", "--interactive", "--init", "--pull", "never",
    "--name", name,
    "--label", "collab-java-ide.sandbox=1",
    ...(opts.runtime ? ["--runtime", opts.runtime] : []),
    // Isolation
    "--network", "none",
    "--user", "10001:10001",
    "--cap-drop", "ALL",
    "--security-opt", "no-new-privileges",
    "--read-only",
    "--tmpfs", "/work:rw,nosuid,nodev,noexec,size=64m,mode=1777",
    "--tmpfs", "/tmp:rw,nosuid,nodev,noexec,size=16m,mode=1777",
    "--workdir", "/work",
    // Resource limits (memory-swap equal to memory means no swap)
    "--memory", `${limits.memoryMb}m`,
    "--memory-swap", `${limits.memoryMb}m`,
    "--cpus", String(limits.cpus),
    "--pids-limit", String(limits.pids),
    "--ulimit", "nofile=1024:1024",
    "--ulimit", "core=0",
    // Output is streamed to us and capped; do not also let it fill the host's disk.
    "--log-driver", "none",
    "--env", "LANG=C.UTF-8",
    "--entrypoint", "bash",
    opts.image,
    "-c", script, "sandbox", ...scriptArgs,
  ];
}

/** Runs each compile and each run in its own throwaway, locked-down container. */
export class DockerRunner implements SandboxRunner {
  readonly name = "docker";
  readonly isolated = true;
  private readonly opts: DockerOptions;
  private pulling: Promise<string | null> | null = null;

  constructor(opts: DockerOptions) {
    this.opts = opts;
  }

  async check(): Promise<string | null> {
    try {
      await exec("docker", ["version", "--format", "{{.Server.Version}}"], { timeout: 10_000, windowsHide: true });
    } catch {
      return "Docker is not available to the server. Start Docker, or use the local runner for trusted development (npm run dev:local).";
    }
    try {
      await exec("docker", ["image", "inspect", this.opts.image], { timeout: 10_000, windowsHide: true });
      return null;
    } catch {
      // Pulled ahead of time: a first run must not spend its time limit downloading.
      this.pulling ??= this.pull().finally(() => (this.pulling = null));
      return this.pulling;
    }
  }

  private async pull(): Promise<string | null> {
    console.log(`Pulling ${this.opts.image}...`);
    try {
      await exec("docker", ["pull", "--quiet", this.opts.image], { windowsHide: true });
      return null;
    } catch (err) {
      console.error(err);
      return `Could not pull the Java image ${this.opts.image}. See the server log.`;
    }
  }

  async compile(files: SourceFile[], signal: AbortSignal): Promise<CompileResult> {
    const { limits } = this.opts;
    const name = containerName("compile");
    const classes: Buffer[] = [];
    let diagnostics = "";
    const decoder = new StringDecoder("utf8");

    const proc = supervise({
      command: "docker",
      args: dockerRunArgs(this.opts, name, COMPILE_SCRIPT, [
        insideTimeout(limits.compileTimeoutMs), ...files.map((f) => f.path),
      ]),
      timeoutMs: limits.compileTimeoutMs,
      maxOutputBytes: MAX_CLASSES_BYTES,
      onStdout: (chunk) => void classes.push(chunk),
      onStderr: (chunk) => {
        if (diagnostics.length < limits.maxOutputBytes) diagnostics += decoder.write(chunk);
      },
      kill: (child) => killContainer(name, child),
    });
    proc.stdin.end(await tarOf(files));

    const exit = describeExit(await withAbort(proc, signal), diagnostics);
    const ok = exit.reason === "exit" && exit.exitCode === 0;
    return { exit, diagnostics, program: ok ? this.program(Buffer.concat(classes)) : null };
  }

  private program(classes: Buffer): CompiledProgram {
    const { limits } = this.opts;
    return {
      dispose: async () => {},
      run: (mainClass, onOutput) => {
        const name = containerName("run");
        const stdout = new StringDecoder("utf8");
        const stderr = new StringDecoder("utf8");
        let errTail = "";
        const proc = supervise({
          command: "docker",
          args: dockerRunArgs(this.opts, name, RUN_SCRIPT, [
            String(classes.length), insideTimeout(limits.runTimeoutMs),
            ...javaFlags(limits.memoryMb), "-cp", "out", mainClass,
          ]),
          timeoutMs: limits.runTimeoutMs,
          maxOutputBytes: limits.maxOutputBytes,
          onStdout: (chunk) => onOutput("stdout", stdout.write(chunk)),
          onStderr: (chunk) => {
            const text = stderr.write(chunk);
            errTail = (errTail + text).slice(-500);
            onOutput("stderr", text);
          },
          kill: (child) => killContainer(name, child),
        });
        proc.stdin.write(classes);
        return {
          done: proc.done.then((exit) => describeExit(exit, errTail)),
          stop: proc.stop,
          writeStdin: (text) => void proc.stdin.write(text),
          closeStdin: () => void proc.stdin.end(),
        };
      },
    };
  }
}

const containerName = (step: string) => `collab-java-${step}-${randomUUID()}`;

/** A backstop inside the container, in case this server dies before it can kill the container. */
const insideTimeout = (ms: number) => String(Math.ceil(ms / 1000) + 5);

function describeExit(exit: ExitInfo, stderr: string): ExitInfo {
  if (exit.reason !== "exit") return exit;
  // 125 is docker's own failure code, but a program may also choose it.
  if (exit.exitCode === 125 && /^docker: /m.test(stderr)) return { ...exit, error: "Docker could not start the sandbox container." };
  // SIGKILL that we did not send: the kernel's out-of-memory killer.
  if (exit.exitCode === 137) return { ...exit, outOfMemory: true };
  return exit;
}

/**
 * Killing the docker CLI does not stop its container, so ask the daemon. The
 * container may not exist yet if we are asked right after spawning: retry.
 */
async function killContainer(name: string, child: ChildProcess) {
  for (let attempt = 0; attempt < 20 && child.exitCode === null; attempt++) {
    try {
      await exec("docker", ["kill", name], { timeout: 10_000, windowsHide: true });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  setTimeout(() => child.exitCode === null && child.kill("SIGKILL"), 3000).unref();
}

async function tarOf(files: SourceFile[]): Promise<Buffer> {
  const tar = pack();
  for (const file of files) tar.entry({ name: file.path, mode: 0o644 }, file.content);
  tar.finalize();
  const chunks: Buffer[] = [];
  for await (const chunk of tar) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}
