import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";
import { MAX_BACKUPS, type Backup } from "../../shared/protocol.ts";
import { autosave, createBackup, hasUnsavedChanges, newestBackup, restoreBackup, saveNow } from "../src/collab/backups.ts";
import type { RoomSession } from "../src/collab/session.ts";
import { parseRooms, withRoom } from "../src/recentRooms.ts";

/** The parts of a session that backups use. */
function room(files: Record<string, string>) {
  const doc = new Y.Doc();
  const map = doc.getMap<Y.Map<unknown>>("files");
  let next = 0;
  const session = {
    doc,
    files: map,
    backups: doc.getMap<Backup>("backups"),
    newId: () => `id${next++}`,
    path: (id: string) => map.get(id)?.get("path") ?? null,
    text: (id: string) => map.get(id)?.get("content") ?? null,
    addFile(path: string, content: string) {
      const id = this.newId();
      map.set(id, new Y.Map<unknown>([["path", path], ["content", new Y.Text(content)]]));
      return id;
    },
  };
  const ids = Object.entries(files).map(([path, content]) => session.addFile(path, content));
  const type = (text: string) => (map.get(ids[0])!.get("content") as Y.Text).insert(0, text);
  return { session: session as unknown as RoomSession, type, backups: () => [...session.backups.values()] };
}
const of = (list: Backup[], kind: Backup["kind"]) => list.filter((b) => b.kind === kind);

test("saving keeps a copy, and does nothing when nothing changed", () => {
  const { session, type, backups } = room({ "Main.java": "class Main {}" });
  assert.equal(hasUnsavedChanges(session), true);
  assert.equal(saveNow(session, "Ada"), null);
  assert.equal(hasUnsavedChanges(session), false);
  saveNow(session, "Ada");
  assert.equal(backups().length, 1);
  type("// hi\n");
  assert.equal(hasUnsavedChanges(session), true);
  saveNow(session, "Ada");
  assert.equal(newestBackup(session)!.files[0].content, "// hi\nclass Main {}");
  assert.equal(backups().length, 2);
});

test("old quick saves and autosaves make room, but named backups stay", () => {
  const { session, type, backups } = room({ "Main.java": "" });
  createBackup(session, "Keep me", "Ada");
  for (let i = 0; i < 40; i++) {
    type("a");
    saveNow(session, "Ada");
    type("b");
    autosave(session, "Ada");
  }
  assert.equal(of(backups(), "save").length, 12);
  assert.equal(of(backups(), "auto").length, 8);
  assert.ok(backups().some((b) => b.name === "Keep me"));
  assert.equal(newestBackup(session)!.files[0].content.length, 80);
});

test("saving still works when named backups are full, and restoring does too", () => {
  const { session, type, backups } = room({ "Main.java": "old" });
  for (let i = 0; i < MAX_BACKUPS; i++) assert.equal(createBackup(session, `b${i}`, "Ada"), null);
  assert.match(createBackup(session, "one more", "Ada")!, /Delete one first/);
  type("new ");
  assert.equal(saveNow(session, "Ada"), null);
  type("newer ");
  assert.equal(restoreBackup(session, backups().find((b) => b.name === "b0")!, "Ada"), null);
  assert.equal(hasUnsavedChanges(session), true);
  assert.ok(backups().some((b) => b.files[0].content === "newer new old"), "what was there before restoring is kept");
});

test("a large project drops its oldest saves instead of refusing to save", () => {
  const { session, type, backups } = room({ "Main.java": "x".repeat(1_500_000) });
  createBackup(session, "Keep me", "Ada");
  for (let i = 0; i < 4; i++) {
    type("y");
    assert.equal(saveNow(session, "Ada"), null);
  }
  assert.equal(of(backups(), "save").length, 1);
  assert.ok(newestBackup(session)!.files[0].content.startsWith("yyyyx"));
  assert.ok(backups().some((b) => b.name === "Keep me"));
});

test("an empty room has nothing to save", () => {
  const { session, backups } = room({});
  assert.match(saveNow(session, "Ada")!, /no files/);
  autosave(session, "Ada");
  assert.equal(backups().length, 0);
});

test("recent rooms: newest first, no repeats, damaged data ignored", () => {
  const id = (c: string) => c.repeat(20);
  let rooms = withRoom([], { id: id("a"), at: 1, files: [] });
  rooms = withRoom(rooms, { id: id("b"), at: 2, files: [] });
  rooms = withRoom(rooms, { id: id("a"), at: 3, files: ["Main.java"] });
  assert.deepEqual(rooms.map((r) => [r.id[0], r.at]), [["a", 3], ["b", 2]]);
  assert.deepEqual(parseRooms(JSON.stringify(rooms)), rooms);
  for (const bad of [null, "", "{", "{}", "[null]", '[{"id":"javascript:x","at":1,"files":[]}]']) assert.deepEqual(parseRooms(bad), []);
});
