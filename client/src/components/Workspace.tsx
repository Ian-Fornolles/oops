import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Problem } from "../../../shared/protocol.ts";
import { currentFiles, downloadZip, saveNow } from "../collab/backups.ts";
import { useFiles, useMainClasses, usePeers, useRoomState, useSaves, type FileEntry } from "../collab/hooks.ts";
import { listPeers, randomColor, type Peer } from "../collab/presence.ts";
import { packageOfPath, RoomSession } from "../collab/session.ts";
import { CodeEditor, type RevealTarget } from "./CodeEditor.tsx";
import { ConsolePanel } from "./ConsolePanel.tsx";
import { FileExplorer } from "./FileExplorer.tsx";
import { CloseIcon, FilesIcon, PlayIcon, SaveIcon, StopIcon } from "./icons.tsx";
import { useResize } from "./useResize.ts";
import { Logo } from "./Logo.tsx";
import { SettingsMenu } from "./SettingsMenu.tsx";
import { usePhone } from "./usePhone.ts";
import { SoundToggle } from "./SoundToggle.tsx";
import { rememberRoom } from "../recentRooms.ts";
import { play } from "../sounds.ts";

export default function Workspace({ roomId, name, onLeave }: { roomId: string; name: string; onLeave(): void }) {
  const [session, setSession] = useState<RoomSession | null>(null);
  useEffect(() => {
    const created = new RoomSession(roomId, { name, color: randomColor() });
    setSession(created);
    return () => created.destroy();
  }, [roomId, name]);
  return session && <Ide key={session.doc.clientID} session={session} onLeave={onLeave} />;
}

function Ide({ session, onLeave }: { session: RoomSession; onLeave(): void }) {
  const room = useRoomState(session);
  const files = useFiles(session);
  const peers = usePeers(session);
  const mainClasses = useMainClasses(session);

  const [openIds, setOpenIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pinnedMain, setPinnedMain] = useState<string | null>(null);
  const [reveal, setReveal] = useState<RevealTarget | null>(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const online = room.connection === "online";

  // On phones the code has the screen, and the rest opens over it.
  const isPhone = usePhone();
  const [showFiles, setShowFiles] = useState(false);
  const [showConsole, setShowConsole] = useState(false);

  const openFile = useCallback((id: string) => {
    setOpenIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    setActiveId(id);
    setPinnedMain(null); // back to running whatever is in front
    setShowFiles(false);
  }, []);
  const closeTab = useCallback(
    (id: string) => {
      const next = openIds.filter((other) => other !== id);
      setOpenIds(next);
      if (activeId === id) setActiveId(next[Math.min(openIds.indexOf(id), next.length - 1)] ?? null);
    },
    [openIds, activeId],
  );

  // Start on the entry point once the workspace arrives.
  const openedFirst = useRef(false);
  useEffect(() => {
    if (!room.synced || openedFirst.current || !files.length) return;
    openedFirst.current = true;
    openFile((files.find((f) => mainClasses.has(f.id)) ?? files[0]).id);
  }, [room.synced, files, mainClasses, openFile]);

  // Close tabs whose file was deleted, by anyone.
  useEffect(() => {
    const gone = openIds.find((id) => !session.files.has(id));
    if (gone !== undefined) closeTab(gone);
  }, [files, openIds, session, closeTab]);

  // What Run runs: an explicit choice, else the file in front, else the last or only entry point.
  const runnable = [...new Set(mainClasses.values())].sort();
  const candidates = [pinnedMain, activeId && mainClasses.get(activeId), room.run.mainClass, runnable[0]];
  const target = candidates.find((name) => name && runnable.includes(name)) ?? null;
  const running = room.run.phase !== "idle";
  const run = () => {
    if (!target || !online || running) return;
    session.control({ type: "run", mainClass: target });
    setShowConsole(true);
  };
  const saves = useSaves(session, room.synced);
  const save = () => {
    if (!room.synced) return;
    const problem = saveNow(session, listPeers(session.awareness)[0].name);
    session.notify(problem);
    if (problem) return;
    play("save");
    // Asks the browser not to clear this site's copy of the code when space runs low.
    void navigator.storage?.persist?.().catch(() => {});
  };
  useEffect(() => {
    if (room.synced) rememberRoom(session.roomId, files.map((f) => f.path));
  }, [room.synced, session, files]);

  const latest = useRef({ run, save });
  useEffect(() => void (latest.current = { run, save }));
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault(); // the browser would save the web page
        if (!event.repeat) latest.current.save();
      }
      if (event.key === "Escape") setShowFiles(false);
      if (event.ctrlKey && event.key === "F11") {
        event.preventDefault();
        latest.current.run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openProblem = (problem: Problem) => {
    const file = files.find((f) => f.path === problem.path);
    if (!file) return session.notify(`${problem.path} has been renamed or deleted since that compile.`);
    openFile(file.id);
    setReveal({ fileId: file.id, line: problem.line, column: problem.column });
  };

  const [explorerWidth, explorerHandle] = useResize("x", { initial: 230, min: 150, max: 480 });
  const [consoleHeight, consoleHandle] = useResize("y", { initial: 230, min: 90, max: 600 });

  // This browser may still hold the code when the server does not.
  const rescue = files.length > 0 && (
    <button onClick={() => void downloadZip("java-project", currentFiles(session))}>Download the copy in this browser</button>
  );
  if (room.fatal) {
    return (
      <main className="full-message">
        <p>{room.fatal}</p>
        {rescue}
        <button onClick={onLeave}>Go to the start page</button>
      </main>
    );
  }
  if (!room.synced) {
    if (room.connection !== "offline") return <p className="full-message">Joining room…</p>;
    return (
      <main className="full-message">
        <p>Cannot reach the server. Trying again…</p>
        {rescue}
      </main>
    );
  }

  const runButton = running ? (
    <button className="stop" disabled={!online} onClick={() => session.control({ type: "stop" })}><StopIcon /> Stop</button>
  ) : (
    <button className="run" disabled={!target || !online} title={target ? "Run (Ctrl+Enter)" : "Add a main method to run"} onClick={run}>
      <PlayIcon /> Run
    </button>
  );
  const classToRun = (
    <select aria-label="Class to run" disabled={running || !runnable.length} value={target ?? ""} onChange={(e) => setPinnedMain(e.target.value)}>
      {!runnable.length && <option value="">No main method</option>}
      {runnable.map((name) => <option key={name}>{name}</option>)}
    </select>
  );
  const saveButton = (
    <button
      className={saves.unsaved ? "save unsaved" : "save"}
      title="Save a copy of every file you can go back to (Ctrl+S). Find them under Backups."
      onClick={save}
    >
      <SaveIcon /> {saves.unsaved || saves.at === null ? "Save" : "Saved"}
    </button>
  );
  const leaveButton = <button title="Go to the start page" onClick={onLeave}>Leave</button>;
  const lastSave = saves.at === null ? "No saves yet" : `Last save ${savedAt(saves.at)}`;
  const explorer = <FileExplorer session={session} files={files} peers={peers} problems={room.problems} activeId={activeId} onOpen={openFile} />;

  return (
    <div className={isPhone ? "ide phone" : "ide"} style={{ "--explorer": `${explorerWidth}px`, "--console": `${consoleHeight}px` } as CSSProperties}>
      {isPhone ? (
        <header className="toolbar">
          <button className="files-button" aria-label="Files" aria-expanded={showFiles} onClick={() => setShowFiles(!showFiles)}><FilesIcon /></button>
          <Logo />
          <People peers={peers} files={files} />
          {runButton}
          <SettingsMenu>
            <div className="settings-actions">
              {saveButton}
              <CopyLink />
              {leaveButton}
            </div>
            <label className="field">Class to run{classToRun}</label>
            <SoundToggle />
            <p>{lastSave}</p>
            {room.runner && !room.runner.isolated && <p className="warning">Runs are not sandboxed: only share this room with people you trust.</p>}
          </SettingsMenu>
        </header>
      ) : (
        <header className="toolbar">
          <Logo />
          <div className="run-controls">{runButton}{classToRun}</div>
          {saveButton}
          <People peers={peers} files={files} />
          <CopyLink />
          {leaveButton}
          <SoundToggle />
        </header>
      )}

      {!isPhone && explorer}
      {!isPhone && <div className="resize-x" aria-label="Resize file list" {...explorerHandle} />}
      {isPhone && showFiles && (
        <>
          <div className="scrim" onClick={() => setShowFiles(false)} />
          {explorer}
        </>
      )}

      <main className="center">
        <Tabs files={files} peers={peers} openIds={openIds} activeId={activeId} onOpen={openFile} onClose={closeTab} />
        <CodeEditor
          session={session}
          openIds={openIds}
          activeId={activeId}
          problems={room.problems}
          reveal={reveal}
          onRun={run}
          onCursor={(line, column) => setCursor({ line, column })}
        />
        {activeId === null && <p className="empty editor-empty">Open a file from the list to edit it.</p>}
      </main>

      {!isPhone && <div className="resize-y" aria-label="Resize console" {...consoleHandle} />}
      <ConsolePanel session={session} onOpenProblem={openProblem} fold={isPhone ? { isOpen: showConsole, set: setShowConsole } : undefined} />

      {/* Phones hear about the connection only when it is lost. The rest is in their settings. */}
      {isPhone && !online && <footer className="status-bar"><span className="warning">Offline. Your edits will sync later.</span></footer>}
      {!isPhone && <footer className="status-bar">
        <span className={online ? "" : "warning"}>{online ? "Connected" : "Offline. Your edits will sync when the connection is back."}</span>
        {room.runner && !room.runner.isolated && (
          <span className="warning" title="Programs run directly on the server's machine. Only share this room with people you trust.">
            Runs are not sandboxed
          </span>
        )}
        <span title="Typing is always shared and kept as you go. A save is a copy you can go back to. One is also made every 5 minutes while people edit.">
          {lastSave}
        </span>
        {activeId && <span className="position">Ln {cursor.line}, Col {cursor.column}</span>}
      </footer>}
      {room.notice && <Toast key={room.notice} message={room.notice} onDone={() => session.notify(null)} />}
    </div>
  );
}

const savedAt = (at: number) => {
  const date = new Date(at);
  const isToday = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, { ...(!isToday && { day: "numeric", month: "short" }), hour: "numeric", minute: "2-digit" });
};

interface TabsProps {
  files: FileEntry[];
  peers: Peer[];
  openIds: string[];
  activeId: string | null;
  onOpen(id: string): void;
  onClose(id: string): void;
}

function Tabs({ files, peers, openIds, activeId, onOpen, onClose }: TabsProps) {
  const paths = useMemo(() => new Map(files.map((f) => [f.id, f.path])), [files]);
  const nameOf = (id: string) => paths.get(id)?.split("/").at(-1);
  return (
    <div className="tabs" role="tablist" aria-label="Open files">
      {openIds.map((id) => {
        const path = paths.get(id);
        if (!path) return null;
        const name = path.slice(path.lastIndexOf("/") + 1);
        // Every package tends to have a Main.java, so say whose it is when two are open.
        const isAmbiguous = openIds.some((other) => other !== id && nameOf(other) === name);
        const label = isAmbiguous && path !== name ? `${name} · ${packageOfPath(path)}` : name;
        return (
          <div key={id} role="presentation" className={`tab ${id === activeId ? "active" : ""}`} onAuxClick={(e) => e.button === 1 && onClose(id)}>
            <button role="tab" aria-selected={id === activeId} title={path} onClick={() => onOpen(id)}>
              {label}
              {peers.filter((p) => !p.isSelf && p.fileId === id).map((p) => (
                <span key={p.clientId} className="dot" style={{ background: p.color }} title={p.name} />
              ))}
            </button>
            <button className="icon" aria-label={`Close ${name}`} onClick={() => onClose(id)}><CloseIcon /></button>
          </div>
        );
      })}
    </div>
  );
}

const initials = (name: string) =>
  name.split(/\s+/).slice(0, 2).map((word) => [...word][0] ?? "").join("").toUpperCase();

function People({ peers, files }: { peers: Peer[]; files: FileEntry[] }) {
  const where = (peer: Peer) => {
    if (peer.isSelf) return `${peer.name} (you)`;
    const path = files.find((f) => f.id === peer.fileId)?.path;
    return path ? `${peer.name}, in ${path}` : peer.name;
  };
  return (
    <ul className="people" aria-label="People in this room">
      {peers.map((p) => (
        <li key={p.clientId} style={{ background: p.color }} title={where(p)} aria-label={where(p)}>{initials(p.name)}</li>
      ))}
    </ul>
  );
}

function CopyLink() {
  const [label, setLabel] = useState("Copy link");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setLabel("Link copied");
    } catch {
      setLabel("Copy it from the address bar"); // the clipboard needs https or localhost
    }
    setTimeout(() => setLabel("Copy link"), 2500);
  };
  return <button onClick={() => void copy()}>{label}</button>;
}

function Toast({ message, onDone }: { message: string; onDone(): void }) {
  const done = useRef(onDone);
  useEffect(() => {
    const timer = setTimeout(() => done.current(), 5000);
    return () => clearTimeout(timer);
  }, []);
  return <div className="toast" role="alert">{message}</div>;
}
