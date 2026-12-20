import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import { WebSocket } from "ws";
import * as awarenessProtocol from "y-protocols/awareness";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import { CLOSE_BLOCKED, MSG_AWARENESS, MSG_CONTROL, MSG_SYNC, type Account, type BlockedAccount, type ClientControl, type ServerControl, type SiteConfig, type Visitor } from "../../shared/protocol.ts";
import { createApp, type App } from "../src/app.ts";
import { Auth } from "../src/auth.ts";
import { KEEP_VISITS_MS, People } from "../src/people.ts";
import type { SandboxRunner } from "../src/execution/types.ts";

const ORIGIN = "http://localhost:5173";
const CLIENT = "test-client.apps.googleusercontent.com";
const runner: SandboxRunner = { name: "none", isolated: true, check: async () => null, compile: () => Promise.reject(new Error("unused")) };

const google = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");
const googleKeys = createLocalJWKSet({ keys: [{ ...(await exportJWK(google.publicKey)), kid: "g", alg: "RS256" }] });

let app: App;
let dataDir: string;
let base: string;

before(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), "oops-auth-"));
  const auth = new Auth({ clientId: CLIENT, adminEmails: ["Boss@Gmail.com"], secret: "s".repeat(32), googleKeys });
  app = createApp(runner, dataDir, auth, ["Banned@gmail.com", "boss@gmail.com"]);
  await new Promise<void>((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  base = `127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(async () => {
  await app.close();
  await rm(dataDir, { recursive: true, force: true });
});

/** A token as Google makes them, except for `changes`. */
function token(email: string, changes: JWTPayload = {}, key = google.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: "https://accounts.google.com", aud: CLIENT, sub: "1", email, email_verified: true, name: "N", iat: now, exp: now + 600, ...changes };
  return new SignJWT(claims).setProtectedHeader({ alg: "RS256", kid: "g" }).sign(key);
}
const post = (credential: unknown, origin = ORIGIN) =>
  fetch(`http://${base}/api/session`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify({ credential }),
  });
async function cookieFor(email: string) {
  const response = await post(await token(email));
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie")!.split(";")[0];
}
const createRoom = async (cookie: string) =>
  ((await (await fetch(`http://${base}/api/rooms`, { method: "POST", headers: { Cookie: cookie } })).json()) as { id: string }).id;

class Person {
  readonly ws: WebSocket;
  readonly raw: string[] = [];
  readonly lists: Visitor[][] = [];
  readonly notices: string[] = [];
  readonly themes: string[] = [];
  blocked: BlockedAccount[] = [];
  readonly closed: Promise<number>;
  constructor(room: string, cookie: string, name: string) {
    this.ws = new WebSocket(`ws://${base}/ws/${room}`, { origin: ORIGIN, headers: { Cookie: cookie } });
    this.closed = new Promise((resolve) => this.ws.on("close", (code) => {
      this.awareness.destroy(); // its timer would keep the tests running
      resolve(code);
    }));
    this.ws.on("open", () => this.rename(name));
    this.ws.on("message", (data: Buffer) => {
      this.raw.push(data.toString("latin1"));
      const d = decoding.createDecoder(new Uint8Array(data));
      if (decoding.readVarUint(d) !== MSG_CONTROL) return;
      const message = JSON.parse(decoding.readVarString(d)) as ServerControl;
      if (message.type === "notice") this.notices.push(message.message);
      if (message.type === "theme") this.themes.push(message.theme);
      if (message.type !== "visitors") return;
      this.lists.push(message.visitors);
      this.blocked = message.blocked;
    });
  }
  private readonly awareness = new awarenessProtocol.Awareness(new Y.Doc());
  rename(name: string) {
    this.awareness.setLocalState({ user: { name, color: "#ffffff" } });
    const e = encoding.createEncoder();
    encoding.writeVarUint(e, MSG_AWARENESS);
    encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.awareness.clientID]));
    this.ws.send(encoding.toUint8Array(e));
  }
  send(message: ClientControl) {
    const e = encoding.createEncoder();
    encoding.writeVarUint(e, MSG_CONTROL);
    encoding.writeVarString(e, JSON.stringify(message));
    this.ws.send(encoding.toUint8Array(e));
  }
  leave() {
    this.ws.close();
    return this.closed;
  }
}
async function until(check: () => boolean, what: string) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(`never happened: ${what}`);
}

test("only genuine Google tokens for this site are accepted", async () => {
  const past = Math.floor(Date.now() / 1000) - 3600;
  const unsigned = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${(await token("boss@gmail.com")).split(".")[1]}.`;
  const bad: Record<string, unknown> = {
    "signed by somebody else": await token("boss@gmail.com", {}, stranger.privateKey),
    "made for another site": await token("boss@gmail.com", { aud: "other" }),
    "from another issuer": await token("boss@gmail.com", { iss: "https://evil.example" }),
    "expired": await token("boss@gmail.com", { exp: past }),
    "unconfirmed address": await token("boss@gmail.com", { email_verified: false }),
    "unsigned": unsigned,
    "nonsense": "a.b.c",
    "not text": { a: 1 },
  };
  for (const [what, credential] of Object.entries(bad)) {
    const response = await post(credential);
    assert.equal(response.status, 401, what);
    assert.equal(response.headers.get("set-cookie"), null, what);
  }
  assert.equal((await post(await token("a@gmail.com"), "https://evil.example")).status, 403);
});

test("the cookie remembers who it is, and cannot be edited into an admin", async () => {
  const whoIs = async (cookie: string) =>
    ((await (await fetch(`http://${base}/api/config`, { headers: { Cookie: cookie } })).json()) as SiteConfig).account;
  assert.deepEqual(await whoIs(await cookieFor("BOSS@gmail.com")), { email: "boss@gmail.com", name: "N", isAdmin: true } satisfies Account);

  const friend = await cookieFor("friend@gmail.com");
  assert.equal((await whoIs(friend))?.isAdmin, false);
  const [payload, signature] = friend.slice(friend.indexOf("=") + 1).split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), email: "boss@gmail.com" })).toString("base64url");
  for (const value of [`${forged}.${signature}`, `${forged}.`, forged, `${payload}.${signature}x`, "", "..", `${payload}.${signature}.x`]) {
    assert.equal(await whoIs(`oops_session=${value}`), null, value);
  }
  const header = (await post(await token("a@gmail.com"))).headers.get("set-cookie")!;
  assert.match(header, /HttpOnly; SameSite=Lax/);
});

test("rooms are closed to people who have not signed in", async () => {
  const room = await createRoom(await cookieFor("boss@gmail.com"));
  assert.equal((await fetch(`http://${base}/api/rooms`, { method: "POST" })).status, 401);
  assert.equal((await fetch(`http://${base}/api/rooms/${room}`)).status, 401);
  assert.equal((await fetch(`http://${base}/API/Rooms/${room}`)).status, 401);
  for (const cookie of ["", "oops_session=x.y"]) {
    const ws = new WebSocket(`ws://${base}/ws/${room}`, { origin: ORIGIN, headers: { Cookie: cookie } });
    const error = await new Promise<Error>((resolve) => ws.on("error", resolve));
    assert.match(error.message, /401/);
  }
});

test("admins see everyone's email; nobody else receives any", async () => {
  const boss = await cookieFor("boss@gmail.com");
  const room = await createRoom(boss);
  const friend = new Person(room, await cookieFor("friend@gmail.com"), "Fifi");
  const admin = new Person(room, boss, "The Boss");
  const summary = () => admin.lists.at(-1)?.map((v) => `${v.email} ${v.name} ${v.leftAt === null}`).sort().join(", ");
  await until(() => summary() === "boss@gmail.com The Boss true, friend@gmail.com Fifi true", "both listed");

  const other = new Person(room, await cookieFor("other@gmail.com"), "Otto");
  await until(() => Boolean(summary()?.includes("other@gmail.com Otto true")), "later arrival listed");
  other.rename("The Boss"); // pretending does not help: the email stays
  await until(() => Boolean(summary()?.includes("other@gmail.com The Boss true")), "rename listed");
  await other.leave();
  await until(() => Boolean(summary()?.includes("other@gmail.com The Boss false")), "leaving listed");

  const sent = admin.lists.length;
  for (let i = 0; i < 20; i++) friend.rename("Fifi");
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(admin.lists.length, sent, "nothing changed, so nothing is sent");

  assert.ok(friend.raw.length > 3);
  for (const person of [friend, other]) {
    assert.equal(person.lists.length, 0);
    assert.ok(!person.raw.join("").includes("@gmail.com"), "an email reached someone who is not an admin");
  }
  await Promise.all([friend.leave(), admin.leave()]);
});

test("without a client id, sign-in is off and the page allows no Google code", async () => {
  const open = createApp(runner, dataDir, new Auth({ clientId: null, adminEmails: ["boss@gmail.com"], secret: "s".repeat(32) }));
  await new Promise<void>((resolve) => open.server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${(open.server.address() as AddressInfo).port}`;
    // Even a cookie from when it was on gives nothing.
    const config = await fetch(`${url}/api/config`, { headers: { Cookie: await cookieFor("boss@gmail.com") } });
    const site = (await config.json()) as SiteConfig;
    assert.deepEqual([site.googleClientId, site.account], [null, null]);
    assert.ok(!config.headers.get("content-security-policy")!.includes("google"));
    assert.equal((await fetch(`${url}/api/rooms`, { method: "POST" })).status, 201);
  } finally {
    await open.close();
  }
});

test("an admin's block removes someone from every room, at once and until undone", async () => {
  const boss = await cookieFor("boss@gmail.com");
  const pest = await cookieFor("pest@gmail.com");
  const [room, otherRoom] = [await createRoom(boss), await createRoom(boss)];
  const admin = new Person(room, boss, "Boss");
  const [tab1, tab2, elsewhere] = [new Person(room, pest, "Pest"), new Person(room, pest, "Pest"), new Person(otherRoom, pest, "Pest")];
  const friend = new Person(room, await cookieFor("friend@gmail.com"), "Fifi");
  await until(() => admin.lists.at(-1)?.length === 3, "all listed");
  await until(() => elsewhere.raw.length > 1, "in the other room");

  // Only admins may block, and admins cannot be blocked.
  friend.send({ type: "block", email: "pest@gmail.com" });
  await until(() => friend.notices.includes("Only admins can do that."), "refused");
  for (const email of ["BOSS@gmail.com", "nonsense", "", 5 as unknown as string]) admin.send({ type: "block", email });
  await until(() => admin.notices.length === 4, "all four refused");

  admin.send({ type: "block", email: "Pest@gmail.com" });
  assert.deepEqual(await Promise.all([tab1.closed, tab2.closed, elsewhere.closed]), [CLOSE_BLOCKED, CLOSE_BLOCKED, CLOSE_BLOCKED]);
  await until(() => admin.blocked.some((b) => b.email === "pest@gmail.com" && !b.isPermanent), "listed as blocked");
  assert.ok(admin.lists.at(-1)!.some((v) => v.email === "pest@gmail.com" && v.leftAt !== null));

  // Back in through any door, with the old cookie or a new sign-in.
  assert.equal(await new Person(room, pest, "Innocent").closed, CLOSE_BLOCKED);
  assert.equal(await new Person(room, await cookieFor("PEST@gmail.com"), "Innocent").closed, CLOSE_BLOCKED);
  assert.equal((await fetch(`http://${base}/api/rooms/${room}`, { headers: { Cookie: pest } })).status, 403);
  assert.equal((await fetch(`http://${base}/api/rooms`, { method: "POST", headers: { Cookie: pest } })).status, 403);

  admin.send({ type: "unblock", email: "pest@gmail.com" });
  await until(() => !admin.blocked.some((b) => b.email === "pest@gmail.com"), "unblocked");
  assert.equal((await fetch(`http://${base}/api/rooms/${room}`, { headers: { Cookie: pest } })).status, 200);
  await Promise.all([admin.leave(), friend.leave()]);
});

test("an admin can change the theme of everyone in the room, and nobody else can", async () => {
  const boss = await cookieFor("boss@gmail.com");
  const [room, otherRoom] = [await createRoom(boss), await createRoom(boss)];
  const admin = new Person(room, boss, "Boss");
  const friend = new Person(room, await cookieFor("friend@gmail.com"), "Fifi");
  const elsewhere = new Person(otherRoom, await cookieFor("far@gmail.com"), "Far");
  await until(() => admin.lists.at(-1)?.length === 2 && elsewhere.raw.length > 1, "all in");

  friend.send({ type: "theme", theme: "goth" });
  await until(() => friend.notices.includes("Only admins can do that."), "refused");
  for (const theme of ["", "<b>", "a".repeat(99), { a: 1 } as unknown as string]) admin.send({ type: "theme", theme });
  await until(() => admin.notices.length === 4, "nonsense refused");

  admin.send({ type: "theme", theme: "ukiyoe" });
  await until(() => friend.themes.length > 0 && admin.themes.length > 0, "changed");
  assert.deepEqual([friend.themes, admin.themes, elsewhere.themes], [["ukiyoe"], ["ukiyoe"], []]);
  await Promise.all([admin.leave(), friend.leave(), elsewhere.leave()]);
});

test("a blocked browser that will not hang up changes nothing more", async () => {
  const boss = await cookieFor("boss@gmail.com");
  const room = await createRoom(boss);
  const admin = new Person(room, boss, "Boss");
  const pest = new Person(room, await cookieFor("stubborn@gmail.com"), "Stubborn");
  await until(() => admin.lists.at(-1)?.length === 2, "both listed");
  const doc = new Y.Doc();
  doc.getMap("files").set("evil", "here");
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, MSG_SYNC);
  syncProtocol.writeUpdate(e, Y.encodeStateAsUpdate(doc));
  // Stops reading, so it never answers the server's goodbye, and keeps talking.
  pest.ws.pause();
  admin.send({ type: "block", email: "stubborn@gmail.com" });
  await until(() => admin.blocked.some((b) => b.email === "stubborn@gmail.com"), "blocked");
  const before = admin.raw.length;
  pest.ws.send(encoding.toUint8Array(e));
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(admin.raw.length, before);
  pest.ws.terminate();
  await admin.leave();
});

test("blocks from the server's settings hold, but never against an admin", async () => {
  const boss = await cookieFor("boss@gmail.com");
  const room = await createRoom(boss);
  const admin = new Person(room, boss, "Boss");
  assert.equal(await new Person(room, await cookieFor("banned@gmail.com"), "B").closed, CLOSE_BLOCKED);
  admin.send({ type: "unblock", email: "banned@gmail.com" });
  await until(() => admin.notices.length === 1, "refused");
  assert.deepEqual(admin.blocked.find((b) => b.email === "banned@gmail.com"), { email: "banned@gmail.com", isPermanent: true });
  assert.ok(!admin.blocked.some((b) => b.email === "boss@gmail.com"));
  await admin.leave();
});

test("visits and blocks survive a restart, and visits are erased after a week", async () => {
  const file = path.join(dataDir, "sub", "people.json");
  const options = { file, alwaysBlocked: [], isAdmin: () => false };
  const nobody = new Set<string>();
  let people = new People(options);
  people.see("room", "new@gmail.com", "New", true);
  people.see("room", "old@gmail.com", "Old", true);
  people.setBlocked("pest@gmail.com", true);
  await people.close();

  const saved = JSON.parse(await readFile(file, "utf8"));
  saved.rooms.room["old@gmail.com"].seenAt = Date.now() - KEEP_VISITS_MS - 1000;
  saved.rooms.room["new@gmail.com"].seenAt = Date.now() - KEEP_VISITS_MS + 60_000;
  await writeFile(file, JSON.stringify(saved));
  people = new People(options);
  assert.deepEqual(people.visitors("room", nobody).map((v) => [v.email, v.name]), [["new@gmail.com", "New"]]);
  assert.deepEqual(people.visitors("another", nobody), []);
  assert.ok(people.isBlocked("pest@gmail.com"));
  await people.close();
  assert.ok(!(await readFile(file, "utf8")).includes("old@gmail.com"), "still on disk");

  await writeFile(file, "{ broken");
  const error = console.error;
  console.error = () => {};
  try {
    await new People(options).close(); // starts empty rather than not at all
  } finally {
    console.error = error;
  }
});
