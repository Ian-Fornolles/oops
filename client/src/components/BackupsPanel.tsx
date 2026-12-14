import { useMemo, useState, type FormEvent } from "react";
import { findMainClass } from "../../../shared/java.ts";
import type { Backup } from "../../../shared/protocol.ts";
import { createBackup, currentFiles, downloadZip, restoreBackup } from "../collab/backups.ts";
import { useBackups, useRoomState } from "../collab/hooks.ts";
import { listPeers } from "../collab/presence.ts";
import type { RoomSession } from "../collab/session.ts";
import { PlayIcon } from "./icons.tsx";

const time = (at: number) =>
  new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Saved copies of the project, kept apart from the live files. */
export function BackupsPanel({ session }: { session: RoomSession }) {
  const backups = useBackups(session);
  const [name, setName] = useState("");
  const me = () => listPeers(session.awareness)[0].name;

  const save = (event: FormEvent) => {
    event.preventDefault();
    const problem = createBackup(session, name.trim() || `Backup ${time(Date.now())}`, me());
    session.notify(problem);
    if (!problem) setName("");
  };

  return (
    <div className="backups">
      <form onSubmit={save}>
        <input aria-label="Backup name" placeholder="Name (optional)" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <button>Back up now</button>
        <button type="button" className="link" onClick={() => void downloadZip("java-project", currentFiles(session))}>
          Download current files
        </button>
      </form>
      <ul>
        {backups.map(([id, backup]) => <BackupRow key={id} id={id} backup={backup} session={session} me={me} />)}
        {!backups.length && (
          <li className="empty">Nothing saved yet. Press Ctrl+S to save a copy of every file. You can run it, download it or go back to it later.</li>
        )}
      </ul>
    </div>
  );
}

function BackupRow({ id, backup, session, me }: { id: string; backup: Backup; session: RoomSession; me(): string }) {
  const { run, connection } = useRoomState(session);
  const [confirming, setConfirming] = useState<"restore" | "delete" | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const mainClasses = useMemo(
    () => [...new Set(backup.files.flatMap((file) => findMainClass(file.path, file.content) ?? []))].sort(),
    [backup],
  );
  const target = chosen ?? mainClasses.find((name) => name === run.mainClass) ?? mainClasses[0];

  if (confirming) {
    const isRestore = confirming === "restore";
    const confirm = () => {
      setConfirming(null);
      if (isRestore) session.notify(restoreBackup(session, backup, me()) ?? `Restored ${backup.name}. The previous files were backed up first.`);
      else session.backups.delete(id);
    };
    return (
      <li className="confirm-row" onKeyDown={(e) => e.key === "Escape" && setConfirming(null)}>
        <span className="backup-name">
          {isRestore ? `Replace everyone's files with ${backup.name}?` : `Delete ${backup.name} for everyone?`}
        </span>
        <button autoFocus className="danger" onClick={confirm}>{isRestore ? "Restore" : "Delete"}</button>
        <button onClick={() => setConfirming(null)}>Cancel</button>
      </li>
    );
  }
  return (
    <li>
      <span className="backup-name">
        <strong>{backup.name}</strong>
        <small>{backup.files.length === 1 ? "1 file" : `${backup.files.length} files`}, {time(backup.at)}, by {backup.by}</small>
      </span>
      {mainClasses.length > 1 && (
        <select aria-label={`Class to run from ${backup.name}`} value={target} onChange={(e) => setChosen(e.target.value)}>
          {mainClasses.map((name) => <option key={name}>{name}</option>)}
        </select>
      )}
      <button
        className="run"
        disabled={!target || run.phase !== "idle" || connection !== "online"}
        title={target ? `Run ${target} from this backup. The live files are not touched.` : "This backup has no main method"}
        onClick={() => session.control({ type: "run", mainClass: target, backupId: id })}
      >
        <PlayIcon /> Run
      </button>
      <button onClick={() => void downloadZip(backup.name, backup.files)}>Download</button>
      <button onClick={() => setConfirming("restore")}>Restore</button>
      <button onClick={() => setConfirming("delete")}>Delete</button>
    </li>
  );
}
