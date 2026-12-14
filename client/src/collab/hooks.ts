import { useEffect, useState, useSyncExternalStore } from "react";
import * as Y from "yjs";
import { findMainClass } from "../../../shared/java.ts";
import type { Backup } from "../../../shared/protocol.ts";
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
