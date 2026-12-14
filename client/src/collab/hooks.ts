import { useEffect, useState, useSyncExternalStore } from "react";
import * as Y from "yjs";
import { findMainClass, javaPackageError } from "../../../shared/java.ts";
import type { Backup } from "../../../shared/protocol.ts";
import { autosave, hasUnsavedChanges, newestBackup } from "./backups.ts";
import { listPeers, type Peer } from "./presence.ts";
import type { RoomSession } from "./session.ts";

export interface FileEntry {
  id: string;
  path: string;
}

export const useRoomState = (session: RoomSession) => useSyncExternalStore(session.subscribe, session.getState);

/** The file tree, sorted by path. Typing inside files does not cause updates. */
export function useFiles(session: RoomSession): FileEntry[] {
  const [files, setFiles] = useState<FileEntry[]>([]);
  useEffect(() => {
    const read = () =>
      setFiles(
        [...session.files.keys()]
          .map((id) => ({ id, path: session.path(id) ?? "" }))
          .filter((f) => f.path)
          .sort((a, b) => a.path.localeCompare(b.path)),
      );
    const onEvents = (events: Y.YEvent<Y.AbstractType<unknown>>[]) => {
      if (events.some((e) => e.target instanceof Y.Map)) read();
    };
    read();
    session.files.observeDeep(onEvents);
    return () => session.files.unobserveDeep(onEvents);
  }, [session]);
  return files;
}

/** Names of packages made with New package, including empty ones. */
export function usePackages(session: RoomSession): string[] {
  const [packages, setPackages] = useState<string[]>([]);
  useEffect(() => {
    const read = () => setPackages([...session.packages.keys()].filter((name) => !javaPackageError(name)));
    read();
    session.packages.observe(read);
    return () => session.packages.unobserve(read);
  }, [session]);
  return packages;
}

/** Backups, newest first. */
export function useBackups(session: RoomSession): [string, Backup][] {
  const [backups, setBackups] = useState<[string, Backup][]>([]);
  useEffect(() => {
    const read = () =>
      setBackups([...session.backups.entries()].filter(([, b]) => Array.isArray(b?.files)).sort(([, a], [, b]) => b.at - a.at));
    read();
    session.backups.observe(read);
    return () => session.backups.unobserve(read);
  }, [session]);
  return backups;
}

const AUTOSAVE_MS = 5 * 60_000;

/** Time of the newest save and whether anything changed since. Also autosaves while people edit. */
export function useSaves(session: RoomSession, synced: boolean): { at: number | null; unsaved: boolean } {
  const [saves, setSaves] = useState<{ at: number | null; unsaved: boolean }>({ at: null, unsaved: false });
  useEffect(() => {
    if (!synced) return;
    let timer = 0;
    let edited = false;
    let since = Date.now();
    const read = () => setSaves({ at: newestBackup(session)?.at ?? null, unsaved: hasUnsavedChanges(session) });
    const onBackup = () => {
      since = Date.now();
      read();
    };
    const onEdit = () => {
      edited = true;
      clearTimeout(timer);
      timer = window.setTimeout(read, 400);
    };
    const autosaver = window.setInterval(() => {
      if (!edited || Date.now() - since < AUTOSAVE_MS) return;
      // One browser does it for the whole room.
      const peers = listPeers(session.awareness);
      if (peers.some((peer) => peer.clientId < session.doc.clientID)) return;
      edited = false;
      since = Date.now();
      autosave(session, peers[0].name);
    }, 10_000);
    read();
    session.files.observeDeep(onEdit);
    session.backups.observe(onBackup);
    return () => {
      clearTimeout(timer);
      clearInterval(autosaver);
      session.files.unobserveDeep(onEdit);
      session.backups.unobserve(onBackup);
    };
  }, [session, synced]);
  return saves;
}

/** Runnable classes by file id, recomputed shortly after edits settle. */
export function useMainClasses(session: RoomSession): Map<string, string> {
  const [classes, setClasses] = useState(new Map<string, string>());
  useEffect(() => {
    let timer = 0;
    const read = () => {
      const next = new Map<string, string>();
      for (const id of session.files.keys()) {
        const main = findMainClass(session.path(id) ?? "", session.text(id)?.toString() ?? "");
        if (main) next.set(id, main);
      }
      setClasses((old) => (JSON.stringify([...old]) === JSON.stringify([...next]) ? old : next));
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = window.setTimeout(read, 250);
    };
    read();
    session.files.observeDeep(schedule);
    return () => {
      clearTimeout(timer);
      session.files.unobserveDeep(schedule);
    };
  }, [session]);
  return classes;
}

export function usePeers(session: RoomSession): Peer[] {
  const [peers, setPeers] = useState<Peer[]>([]);
  useEffect(() => {
    // Cursor movement fires this constantly; the UI here only needs who is where.
    const key = (list: Peer[]) => list.map((p) => [p.clientId, p.name, p.color, p.fileId].join()).join("|");
    const read = () =>
      setPeers((old) => {
        const next = listPeers(session.awareness);
        return key(old) === key(next) ? old : next;
      });
    read();
    session.awareness.on("change", read);
    return () => session.awareness.off("change", read);
  }, [session]);
  return peers;
}
