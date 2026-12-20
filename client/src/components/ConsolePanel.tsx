import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ConsoleEntry, Problem, RunOutcome, RunStatus } from "../../../shared/protocol.ts";
import { useBackups, useRoomState } from "../collab/hooks.ts";
import type { RoomSession } from "../collab/session.ts";
import { BarHearts } from "./BarHearts.tsx";
import { BackupsPanel } from "./BackupsPanel.tsx";
import { DownIcon, UpIcon } from "./icons.tsx";
import { ThemesPanel } from "./ThemesPanel.tsx";
import { VisitorsPanel } from "./VisitorsPanel.tsx";

const OUTCOMES: Record<RunOutcome["kind"], { label: string; tone: "good" | "bad" | "muted" }> = {
  success: { label: "Finished", tone: "good" },
  "compile-error": { label: "Compile error", tone: "bad" },
  "runtime-error": { label: "Failed", tone: "bad" },
  timeout: { label: "Time limit reached", tone: "bad" },
  memory: { label: "Memory limit reached", tone: "bad" },
  "output-limit": { label: "Output limit reached", tone: "bad" },
  stopped: { label: "Stopped", tone: "muted" },
  "sandbox-error": { label: "Could not run", tone: "bad" },
};

function describe(run: RunStatus): { label: string; tone: string } {
  const what = run.backup === null ? run.mainClass : `${run.mainClass} from a backup`;
  switch (run.phase) {
    case "queued": return { label: "Waiting for a free sandbox", tone: "busy" };
    case "compiling": return { label: `Compiling ${what}`, tone: "busy" };
    case "running": return { label: `Running ${what}`, tone: "busy" };
  }
  if (!run.outcome) return { label: "Ready", tone: "muted" };
  const { label, tone } = OUTCOMES[run.outcome.kind];
  const time = `${(run.outcome.durationMs / 1000).toFixed(1)} s`;
  const details = run.outcome.kind === "runtime-error" ? `exit code ${run.outcome.exitCode}, ${time}` : time;
  return { label: `${label} (${details})`, tone };
}

interface Props {
  session: RoomSession;
  onOpenProblem(problem: Problem): void;
  /** On phones, the panel folds away to just its tabs. */
  fold?: { isOpen: boolean; set(isOpen: boolean): void };
}

export function ConsolePanel({ session, onOpenProblem, fold }: Props) {
  const { console: entries, problems, run, connection, visitors } = useRoomState(session);
  const [tab, showTab] = useState<"console" | "problems" | "backups" | "visitors" | "themes">("console");
  const setTab = (next: typeof tab) => {
    if (fold) fold.set(!fold.isOpen || next !== tab);
    showTab(next);
  };
  const isOpen = fold?.isOpen ?? true;
  const backups = useBackups(session);
  const status = describe(run);

  // A new run is about its output.
  useEffect(() => {
    if (run.phase === "compiling") showTab("console");
  }, [run.phase]);

  return (
    <section className={isOpen ? "console" : "console folded"} aria-label="Output">
      <BarHearts />
      <header>
        <div role="tablist">
          <button role="tab" aria-selected={tab === "console"} onClick={() => setTab("console")}>Console</button>
          <button role="tab" aria-selected={tab === "problems"} onClick={() => setTab("problems")}>
            Problems{problems.length > 0 && <span className="count">{problems.length}</span>}
          </button>
          <button role="tab" aria-selected={tab === "backups"} onClick={() => setTab("backups")}>
            Backups{backups.length > 0 && <span className="count plain">{backups.length}</span>}
          </button>
          {visitors && (
            <button role="tab" aria-selected={tab === "visitors"} onClick={() => setTab("visitors")}>
              Visitors<span className="count plain">{visitors.list.length}</span>
            </button>
          )}
          {visitors && <button role="tab" aria-selected={tab === "themes"} onClick={() => setTab("themes")}>Themes</button>}
        </div>
        <span className={`run-status ${status.tone}`} role="status">{status.label}</span>
        <button className="link" disabled={!entries.length} onClick={() => session.control({ type: "clear" })}>Clear for everyone</button>
        {fold && (
          <button className="icon fold" aria-label={isOpen ? "Hide the console" : "Show the console"} aria-expanded={isOpen} onClick={() => fold.set(!isOpen)}>
            {isOpen ? <DownIcon /> : <UpIcon />}
          </button>
        )}
      </header>
      {isOpen && tab === "console" && <Output entries={entries} />}
      {isOpen && tab === "problems" && <Problems problems={problems} onOpen={onOpenProblem} />}
      {isOpen && tab === "backups" && <BackupsPanel session={session} />}
      {isOpen && tab === "visitors" && visitors && <VisitorsPanel session={session} visitors={visitors.list} blocked={visitors.blocked} />}
      {isOpen && tab === "themes" && visitors && <ThemesPanel session={session} disabled={connection !== "online"} />}
      {run.phase === "running" && <InputLine session={session} disabled={connection !== "online"} />}
    </section>
  );
}

function Output({ entries }: { entries: ConsoleEntry[] }) {
  const ref = useRef<HTMLPreElement>(null);
  const atBottom = useRef(true);
  // Follow new output only while the reader is at the bottom.
  useLayoutEffect(() => {
    if (atBottom.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [entries]);
  const onScroll = () => {
    const el = ref.current!;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };
  return (
    <pre ref={ref} tabIndex={0} className="output" onScroll={onScroll}>
      {entries.map((e, i) => <span key={i} className={e.stream}>{e.text}</span>)}
      {!entries.length && <span className="system">Run a class with a main method to see its output here.</span>}
    </pre>
  );
}

function Problems({ problems, onOpen }: { problems: Problem[]; onOpen(problem: Problem): void }) {
  return (
    <ul className="problems">
      {problems.map((p, i) => (
        <li key={i}>
          <button onClick={() => onOpen(p)}>
            <span className={p.severity}>{p.severity}</span>
            <span className="message">{p.message}</span>
            <span className="where">{p.path}:{p.line}</span>
          </button>
        </li>
      ))}
      {!problems.length && <li className="empty">No compile errors or warnings.</li>}
    </ul>
  );
}

function InputLine({ session, disabled }: { session: RoomSession; disabled: boolean }) {
  const [text, setText] = useState("");
  const endInput = () => session.control({ type: "eof" });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    session.control({ type: "stdin", text: `${text}\n` });
    setText("");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "d" || !event.ctrlKey) return;
    event.preventDefault();
    endInput();
  };
  return (
    <form className="input-line" onSubmit={submit}>
      <span aria-hidden="true">&gt;</span>
      <input
        aria-label="Program input"
        placeholder="Type input and press Enter"
        spellCheck={false}
        autoComplete="off"
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="button" className="link" title="Close standard input (Ctrl+D)" onClick={endInput}>End input</button>
    </form>
  );
}
