import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { WebSocket } from "ws";
import { CLOSE_BLOCKED } from "../../shared/protocol.ts";
import { RUN_SPEED, STAIRS_START, STEP_RUN, WHITE_NOISE_PATH, type FromWhiteNoise, type ToWhiteNoise } from "../../shared/whiteNoise.ts";
import { createApp } from "../src/app.ts";
import { Auth } from "../src/auth.ts";
import type { SandboxRunner } from "../src/execution/types.ts";

const ORIGIN = "http://localhost:5173";
const runner = { name: "fake", isolated: true, check: async () => null } as unknown as SandboxRunner;
const auth = new Auth({ clientId: "client", adminEmails: [], secret: "x".repeat(32) });
const cookieFor = (email: string) => auth.signIn({ email, name: "Real Name", isAdmin: false }, false).split(";")[0];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function start(t: TestContext, blocked: string[] = []) {
  const dir = await mkdtemp(path.join(tmpdir(), "white-noise-"));
  const app = createApp(runner, dir, auth, blocked);
  await new Promise<void>((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });
  return `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}${WHITE_NOISE_PATH}`;
}

class Visitor {
  got: FromWhiteNoise[] = [];
  ws: WebSocket;
  constructor(url: string, email: string | null) {
    this.ws = new WebSocket(url, { origin: ORIGIN, headers: email ? { Cookie: cookieFor(email) } : {} });
    this.ws.on("message", (data) => this.got.push(JSON.parse(data.toString())));
  }
  send = (message: ToWhiteNoise) => this.ws.send(JSON.stringify(message));
  async next<T extends FromWhiteNoise["type"]>(type: T, matches: (m: Extract<FromWhiteNoise, { type: T }>) => boolean = () => true) {
    for (let i = 0; i < 150; i++) {
      const found = this.got.findLast((m) => m.type === type && matches(m as never));
      if (found) return found as Extract<FromWhiteNoise, { type: T }>;
      await wait(20);
    }
    assert.fail(`No "${type}" message came`);
  }
  async join(name: string, resume: string | null = null, scores: never[] = []) {
    if (this.ws.readyState !== WebSocket.OPEN) await new Promise((resolve, reject) => this.ws.once("open", resolve).once("error", reject));
    this.send({ type: "join", name, resume, scores });
    return this.next("welcome");
  }
}
const stepZ = (steps: number) => STAIRS_START - (steps - 0.5) * STEP_RUN;

test("only signed-in accounts that are not blocked get in", async (t) => {
  const url = await start(t, ["bad@example.com"]);
  await assert.rejects(new Visitor(url, null).join("Nobody"), /401/);
  const blocked = new Visitor(url, "bad@example.com");
  const code = await new Promise((resolve) => blocked.ws.on("close", resolve));
  assert.equal(code, CLOSE_BLOCKED);
});

test("players see each other's name tag and place, and nothing about their account", async (t) => {
  const url = await start(t);
  const a = new Visitor(url, "a@example.com");
  const b = new Visitor(url, "b@example.com");
  await a.join("Ann");
  await b.join("  Bo\n\u0000b  ");
  b.send({ type: "move", x: 1.5, z: -2 });
  const { orbs } = await a.next("orbs", (m) => m.orbs.some((orb) => orb.x === 1.5));
  assert.deepEqual(orbs.map((orb) => orb.name), ["Ann", "Bo b"]);
  assert.deepEqual(Object.keys(orbs[1]).sort(), ["id", "name", "x", "z"]);
  assert.ok(!JSON.stringify(a.got).includes("example.com") && !JSON.stringify(a.got).includes("Real Name"));
  b.ws.close();
  a.got = [];
  assert.equal((await a.next("orbs")).orbs.length, 1);
});

test("a score is the depth really reached, saved only when asked, and given back after the disk is lost", async (t) => {
  const url = await start(t);
  const a = new Visitor(url, "a@example.com");
  await a.join("Ann");
  a.send({ type: "move", x: 0, z: stepZ(12) });
  a.send({ type: "move", x: 0, z: stepZ(90_000) }); // nobody runs that fast
  a.send({ type: "move", x: 0, z: 0 }); // the deepest point counts, not the last
  a.send({ type: "finish" });
  const { steps } = await a.next("finished");
  assert.ok(steps >= 12 && steps < 60, `got ${steps}`);
  a.send({ type: "record", name: "Ann" });
  a.send({ type: "record", name: "Ann again" });
  const { scores, place } = await a.next("scores");
  assert.equal(place, 1);
  assert.deepEqual(scores.map((s) => [s.name, s.steps]), [["Ann", steps]]);

  const other = await start(t); // a server with an empty disk and the same secret
  const b = new Visitor(other, "b@example.com");
  const forged = { ...scores[0], steps: 999_999 };
  const welcome = await b.join("Bob", null, [forged, scores[0]] as never[]);
  assert.deepEqual(welcome.scores, scores);
});

test("running for a while loses no steps", async (t) => {
  const url = await start(t);
  const a = new Visitor(url, "a@example.com");
  await a.join("Ann");
  const began = Date.now();
  let steps = 0;
  while (Date.now() - began < 2500) {
    steps = Math.ceil(40 + ((Date.now() - began) / 1000) * (RUN_SPEED / STEP_RUN));
    a.send({ type: "move", x: 0, z: stepZ(steps) });
    await wait(40);
  }
  await wait(500);
  a.send({ type: "move", x: 0, z: stepZ(steps) });
  a.send({ type: "finish" });
  assert.equal((await a.next("finished")).steps, steps);
});

test("a dropped connection keeps the depth", async (t) => {
  const url = await start(t);
  const a = new Visitor(url, "a@example.com");
  const { resume } = await a.join("Ann");
  a.send({ type: "move", x: 0, z: stepZ(20) });
  await wait(150);
  a.ws.terminate();
  await wait(150);
  const again = new Visitor(url, "a@example.com");
  await again.join("Ann", resume);
  again.send({ type: "finish" });
  assert.equal((await again.next("finished")).steps, 20);
});
