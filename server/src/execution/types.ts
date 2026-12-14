export interface SourceFile {
  path: string;
  content: string;
}

export type StopReason = "exit" | "timeout" | "stopped" | "output-limit" | "spawn-error";

export interface ExitInfo {
  reason: StopReason;
  exitCode: number | null;
  /** Present for spawn-error, or when the sandbox itself failed. */
  error?: string;
  /** The sandbox killed the process for exceeding its memory limit. */
  outOfMemory?: boolean;
}

export interface OutputHandler {
  (stream: "stdout" | "stderr", text: string): void;
}

export interface RunHandle {
  done: Promise<ExitInfo>;
  writeStdin(text: string): void;
  closeStdin(): void;
  stop(): void;
}

export interface CompiledProgram {
  run(mainClass: string, onOutput: OutputHandler): RunHandle;
  /** Frees whatever the compile step left behind. Safe to call once, after the run. */
  dispose(): Promise<void>;
}

export interface CompileResult {
  exit: ExitInfo;
  /** javac's messages, with paths relative to the project root. */
  diagnostics: string;
  /** Null unless javac succeeded. */
  program: CompiledProgram | null;
}

/**
 * The seam between rooms and code execution. Implementations decide where the
 * code runs; nothing above this interface knows about Docker or processes.
 * Callers must pass only files whose paths satisfy javaPathError().
 */
export interface SandboxRunner {
  readonly name: string;
  /** True only if untrusted code can be run safely. */
  readonly isolated: boolean;
  /** Resolves to null when ready, otherwise to a message for the user. */
  check(): Promise<string | null>;
  compile(files: SourceFile[], signal: AbortSignal): Promise<CompileResult>;
}
