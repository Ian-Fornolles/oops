import express, { type NextFunction, type Request, type Response } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { CLOSE_BLOCKED, CLOSE_ROOM_FULL, type SiteConfig } from "../../shared/protocol.ts";
import { WHITE_NOISE_PATH } from "../../shared/whiteNoise.ts";
import { Auth } from "./auth.ts";
import { config } from "./config.ts";
import { Limiter } from "./execution/limiter.ts";
import type { SandboxRunner } from "./execution/types.ts";
import { People } from "./people.ts";
import { RoomStore } from "./roomStore.ts";
import { WhiteNoise } from "./whiteNoise.ts";

const PING_EVERY_MS = 20_000;
const MAX_FRAME_BYTES = 4 * 1024 * 1024;

export interface App {
  server: Server;
  close(): Promise<void>;
}

const authFromConfig = () =>
  new Auth({ clientId: config.googleClientId, adminEmails: config.adminEmails, secret: config.sessionSecret });

export function createApp(runner: SandboxRunner, dataDir = config.dataDir, auth = authFromConfig(), blockedEmails = config.blockedEmails): App {
  const people = new People({
    file: path.join(dataDir, "people.json"), alwaysBlocked: blockedEmails, isAdmin: (email) => auth.isAdmin(email),
  });
  const limiter = new Limiter(config.limits.maxConcurrentRuns);
  const store = new RoomStore(path.join(dataDir, "rooms"), { runner, limiter, people }, config.roomCode);
  const whiteNoise = new WhiteNoise({
    file: path.join(dataDir, "white-noise.json"), seal: (text) => auth.seal(text), isBlocked: (email) => people.isBlocked(email),
  });

  // Google's sign-in button is the only outside code allowed, and only when it is used.
  const google = (path: string) => (auth.required ? ` https://accounts.google.com/gsi/${path}` : "");
  const contentPolicy = [
    "default-src 'self'",
    `script-src 'self'${google("client")}`,
    `connect-src 'self'${google("")}`,
    `frame-src 'self'${google("")}`,
    // Monaco injects styles and starts its worker from this origin.
    `style-src 'self' 'unsafe-inline'${google("style")}`,
    "img-src 'self' data:",
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

  const http = express();
  http.disable("x-powered-by");
  http.set("trust proxy", config.trustProxy);
  http.use((_req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      // Room links are credentials; do not leak them to other sites. Google needs to see the site's
      // name to allow its button, and "strict-origin" sends that without the path.
      "Referrer-Policy": auth.required ? "strict-origin" : "no-referrer",
      "Content-Security-Policy": contentPolicy,
    });
    next();
  });
  http.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  http.get("/api/config", (req, res) => {
    const site: SiteConfig = {
      needsRoomCode: config.roomCode !== null,
      googleClientId: auth.clientId,
      account: auth.fromCookies(req.headers.cookie),
    };
    res.json(site);
  });
  http.post("/api/session", rateLimit(30, 60_000), sameSite, express.json({ limit: "16kb" }), async (req, res) => {
    const credential: unknown = req.body?.credential;
    const account = typeof credential === "string" ? await auth.verifyGoogle(credential) : null;
    if (!account) return void res.status(401).json({ error: "Google sign-in did not work. Try again." });
    res.set("Set-Cookie", auth.signIn(account, req.secure)).json(account);
  });
  http.delete("/api/session", sameSite, (req, res) => void res.set("Set-Cookie", auth.signOut(req.secure)).status(204).end());

  // Everything below is about rooms, which are for signed-in people only.
  http.use("/api/rooms", (req, res, next) => {
    if (!auth.required) return next();
    const account = auth.fromCookies(req.headers.cookie);
    if (!account) res.status(401).json({ error: "Sign in first." });
    else if (people.isBlocked(account.email)) res.status(403).json({ error: "An admin has blocked your account from this site." });
    else next();
  });
  // The limit counts wrong codes too, so it also stops guessing.
  http.post("/api/rooms", rateLimit(30, 60_000), async (req, res) => {
    if (config.roomCode !== null && !sameSecret(req.get("X-Room-Code") ?? "", config.roomCode)) {
      return void res.status(403).json({ error: "That access code is not right." });
    }
    res.status(201).json({ id: await store.create() });
  });
  http.get("/api/rooms/:id", async (req, res) => {
    const room = await store.get(req.params.id);
    if (!room) res.status(404).json({ error: "No such room" });
    else res.json({ id: room.id, people: room.clientCount });
  });
  http.use("/api", (_req, res) => void res.status(404).json({ error: "Not found" }));
  if (existsSync(config.clientDir)) {
    // Built files have a content hash in their name, so browsers may keep them.
    http.use("/assets", express.static(path.join(config.clientDir, "assets"), { immutable: true, maxAge: "1y" }));
    http.use(express.static(config.clientDir));
    // Client-side routes such as /r/<id>.
    http.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: config.clientDir }));
  }
  http.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: "Internal error" });
  });

  const server = createServer(http);
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES });
  const missedPong = new WeakSet<WebSocket>();

  server.on("upgrade", async (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    try {
      // Browsers do not apply same-origin rules to WebSockets, so we must.
      if (!config.allowedOrigins.includes(req.headers.origin ?? "")) {
        console.warn(`Refused a WebSocket from origin ${req.headers.origin}. Add it to ALLOWED_ORIGINS if it is yours.`);
        return refuse("403 Forbidden");
      }
      const account = auth.fromCookies(req.headers.cookie);
      if (auth.required && !account) return refuse("401 Unauthorized");
      if (req.url === WHITE_NOISE_PATH) {
        return wss.handleUpgrade(req, socket, head, (ws) => {
          ws.on("pong", () => missedPong.delete(ws));
          if (account && people.isBlocked(account.email)) ws.close(CLOSE_BLOCKED, "Blocked");
          else whiteNoise.connect(ws, account?.email ?? null);
        });
      }
      const id = /^\/ws\/([^/?]+)$/.exec(req.url ?? "")?.[1];
      const room = id ? await store.get(id) : null;
      if (!room) return refuse("404 Not Found");
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.on("pong", () => missedPong.delete(ws));
        // Not refused before the upgrade, because a page cannot see why that happened.
        if (account && people.isBlocked(account.email)) ws.close(CLOSE_BLOCKED, "Blocked");
        else if (room.clientCount >= config.rooms.maxClients) ws.close(CLOSE_ROOM_FULL, "Room is full");
        else room.connect(ws, account);
      });
    } catch (err) {
      console.error(err);
      refuse("500 Internal Server Error");
    }
  });

  // Two heartbeats: protocol pings let us drop dead sockets, and the app-level
  // ping lets browsers (which cannot see protocol pings) notice a dead server.
  const heartbeat = setInterval(() => {
    store.pingAll();
    for (const ws of wss.clients) {
      if (missedPong.has(ws)) ws.terminate();
      else {
        missedPong.add(ws);
        ws.ping();
      }
    }
  }, PING_EVERY_MS);

  return {
    server,
    async close() {
      clearInterval(heartbeat);
      await store.close();
      await people.close();
      await whiteNoise.close();
      wss.close();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
        for (const ws of wss.clients) ws.terminate();
      });
    },
  };
}

/** For requests that change who is signed in: other websites may not make them. */
function sameSite(req: Request, res: Response, next: NextFunction) {
  if (config.allowedOrigins.includes(req.get("Origin") ?? "")) next();
  else res.status(403).json({ error: "This request came from another website." });
}

/** Compares without revealing, through timing, how much of a guess was right. */
function sameSecret(a: string, b: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Fixed-window limit per client address. */
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, number>();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? "";
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    if (count > max) res.status(429).json({ error: "Too many attempts. Wait a minute and try again." });
    else next();
  };
}
