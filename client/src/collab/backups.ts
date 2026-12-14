import * as Y from "yjs";
import { MAX_BACKUPS, type Backup } from "../../../shared/protocol.ts";
import type { RoomSession } from "./session.ts";

// Keeps a room well under the server's document limit, which counts backups too.
const MAX_BACKUP_CHARS = 4 * 1024 * 1024;
const KEEP = { save: 12, auto: 8 };

export type SourceFile = Backup["files"][number];

export function currentFiles(session: RoomSession): SourceFile[] {
  return [...session.files.keys()]
    .map((id) => ({ path: session.path(id) ?? "", content: session.text(id)?.toString() ?? "" }))
    .filter((file) => file.path)
    .sort((a, b) => a.path.localeCompare(b.path));
}

export const newestBackup = (session: RoomSession): Backup | undefined =>
  [...session.backups.values()].reduce<Backup | undefined>((newest, b) => (!newest || b.at > newest.at ? b : newest), undefined);

/** Whether the files differ from the newest backup or save. */
export function hasUnsavedChanges(session: RoomSession): boolean {
  return JSON.stringify(currentFiles(session)) !== JSON.stringify(newestBackup(session)?.files ?? []);
}

/** Makes a named backup, kept until someone deletes it. Returns why it could not, or null. */
export function createBackup(session: RoomSession, name: string, by: string): string | null {
  const named = [...session.backups.values()].filter((b) => !b.kind).length;
  if (named >= MAX_BACKUPS) return `A room keeps ${MAX_BACKUPS} named backups. Delete one first.`;
  return store(session, name, by);
}

/** Save, as with Ctrl+S. Returns why it could not, or null. */
export function saveNow(session: RoomSession, by: string): string | null {
  return session.files.size && !hasUnsavedChanges(session) ? null : store(session, "Saved", by, "save");
}

export function autosave(session: RoomSession, by: string) {
  if (session.files.size && hasUnsavedChanges(session)) store(session, "Autosave", by, "auto");
}

function store(session: RoomSession, name: string, by: string, kind?: Backup["kind"]): string | null {
  const files = currentFiles(session);
  if (!files.length) return "There are no files to save.";
  // Never older than an existing one, even if somebody's clock runs ahead.
  const at = Math.max(Date.now(), (newestBackup(session)?.at ?? 0) + 1);
  const backup: Backup = { name, by, at, files, ...(kind && { kind }) };

  const size = (b: Backup) => b.files.reduce((sum, file) => sum + file.path.length + file.content.length, 200);
  const replaceable = [...session.backups.entries()].filter(([, b]) => b.kind).sort(([, x], [, y]) => x.at - y.at);
  let used = [...session.backups.values()].reduce((sum, b) => sum + size(b), size(backup));
  const dropped: string[] = [];
  const drop = ([id, b]: [string, Backup]) => {
    dropped.push(id);
    used -= size(b);
  };
  if (kind) {
    const same = replaceable.filter(([, b]) => b.kind === kind);
    same.slice(0, Math.max(0, same.length + 1 - KEEP[kind])).forEach(drop);
  }
  for (const entry of replaceable) if (used > MAX_BACKUP_CHARS && !dropped.includes(entry[0])) drop(entry);
  if (used > MAX_BACKUP_CHARS) return "Backups have used up this room's space. Download and delete some first.";

  session.doc.transact(() => {
    for (const id of dropped) session.backups.delete(id);
    session.backups.set(session.newId(), backup);
  });
  return null;
}

/**
 * Makes the live files match a backup, after backing up what is there now.
 * Files with the same path are edited in place, so open tabs and cursors stay.
 */
export function restoreBackup(session: RoomSession, backup: Backup, by: string): string | null {
  const problem = session.files.size ? store(session, `Before restoring ${backup.name}`, by, "save") : null;
  if (problem) return `${problem} The current files are backed up before restoring.`;
  session.doc.transact(() => {
    const wanted = new Map(backup.files.map((file) => [file.path, file.content]));
    for (const id of [...session.files.keys()]) {
      const path = session.path(id);
      const text = session.text(id);
      const content = path === null ? undefined : wanted.get(path);
      if (content === undefined || !text) session.files.delete(id);
      else {
        replaceText(text, content);
        wanted.delete(path!);
      }
    }
    for (const [path, content] of wanted) session.addFile(path, content);
  });
  return null;
}

/** Edits only the part that differs. */
function replaceText(text: Y.Text, next: string) {
  const old = text.toString();
  let start = 0;
  while (start < old.length && start < next.length && old[start] === next[start]) start++;
  let end = 0;
  while (end < old.length - start && end < next.length - start && old[old.length - 1 - end] === next[next.length - 1 - end]) end++;
  if (old.length - start - end) text.delete(start, old.length - start - end);
  if (next.length - start - end) text.insert(start, next.slice(start, next.length - end));
}

/** Saves files to this computer as a zip. */
export async function downloadZip(name: string, files: SourceFile[]) {
  const { strToU8, zipSync } = await import("fflate");
  const zip = zipSync(Object.fromEntries(files.map((file) => [file.path, strToU8(file.content)])));
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[^\p{L}\p{N} _-]+/gu, "-").trim() || "java-project"}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
