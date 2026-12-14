import * as Y from "yjs";
import { MAX_BACKUPS, type Backup } from "../../../shared/protocol.ts";
import type { RoomSession } from "./session.ts";

// Keeps a room well under the server's document limit, which counts backups too.
const MAX_BACKUP_CHARS = 4 * 1024 * 1024;

export type SourceFile = Backup["files"][number];

export function currentFiles(session: RoomSession): SourceFile[] {
  return [...session.files.keys()]
    .map((id) => ({ path: session.path(id) ?? "", content: session.text(id)?.toString() ?? "" }))
    .filter((file) => file.path)
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** Saves a copy of every file. Returns why it could not, or null. */
export function createBackup(session: RoomSession, name: string, by: string): string | null {
  const files = currentFiles(session);
  if (!files.length) return "There are no files to back up.";
  if (session.backups.size >= MAX_BACKUPS) return `A room keeps ${MAX_BACKUPS} backups. Delete one first.`;
  const backup: Backup = { name, by, at: Date.now(), files };
  const used = [...session.backups.values()].reduce((sum, b) => sum + JSON.stringify(b).length, 0);
  if (used + JSON.stringify(backup).length > MAX_BACKUP_CHARS) return "Backups have used up this room's space. Download and delete some first.";
  session.backups.set(session.newId(), backup);
  return null;
}

/**
 * Makes the live files match a backup, after backing up what is there now.
 * Files with the same path are edited in place, so open tabs and cursors stay.
 */
export function restoreBackup(session: RoomSession, backup: Backup, by: string): string | null {
  const problem = session.files.size ? createBackup(session, `Before restoring ${backup.name}`, by) : null;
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
