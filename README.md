# OOPs!

A collaborative Java IDE in the browser. People join a room by link, edit the same `.java` files at the same time, and share one Run button and one console.

- **Files:** create, rename and delete, with packages (`com/acme/App.java`) grouped as in Eclipse.
- **Editor:** Monaco with tabs, Java highlighting, named cursors and selections for everyone, and undo that only reverts your own edits.
- **Runs:** `javac` then `java`, with live output, standard input, a stop button, and compile errors marked in the editor and listed under Problems.
- **Rooms:** saved to disk, so they survive restarts. Edits made while offline merge on reconnect.

## Run it

You need Node 22 or newer.

### With Docker (sandboxed)

Start Docker, then:

```
docker pull eclipse-temurin:21-jdk
npm install
npm run dev
```

Open http://oops.localhost:5173, create a room, and open its link in a second tab. Browsers send every `.localhost` name to your own machine, so there is nothing to set up; plain `localhost` works too.

### Without Docker (trusted development only)

Uses the JDK on your `PATH`:

```
npm install
npm run dev:local
```

> **This runner is not a sandbox.** Anyone in a room can run any code as your user account. The server listens on your own machine only by default, the UI shows a warning, and the runner refuses to start with `NODE_ENV=production`.

### Everything in Docker

```
docker pull eclipse-temurin:21-jdk
docker compose up --build
```

Open http://oops.localhost:3001. Compose mounts the Docker socket; read [Security](#security) first.

### Let people on other machines join

The server accepts WebSockets only from origins you list. In PowerShell, with Docker running and your own LAN address:

```powershell
npm run build
$env:HOST = "0.0.0.0"; $env:ALLOWED_ORIGINS = "http://192.168.1.20:3001"; npm start
```

Use an HTTPS reverse proxy for anything beyond a network you trust.

### Host it so friends only need a link

- [deploy/RENDER.md](deploy/RENDER.md): Render, free with no card. Sleeps when unused, slow runs, no real sandbox; for friends you trust.
- [deploy/HOSTING.md](deploy/HOSTING.md): your own Ubuntu server, free on Oracle Cloud with a card. Faster, with a gVisor sandbox per run.

### Checks

```
npm run typecheck
npm test
```

Tests for a runner are skipped when its JDK or Docker is missing. Run them once with Docker available before relying on the sandbox.

## Structure

```
shared/
  protocol.ts             message types used by both sides
  java.ts                 file path rules, main class detection
server/src/
  index.ts  config.ts     startup and settings
  app.ts                  HTTP API, WebSocket upgrade, origin check
  auth.ts                 Google sign-in, session cookie, who is an admin
  people.ts               who visited in the last 7 days, who is blocked
  roomStore.ts            create, load, save and unload rooms
  room.ts                 one room: sync, presence, runs, console
  execution/
    types.ts              SandboxRunner interface
    dockerRunner.ts       one locked-down container per compile and per run
    localRunner.ts        plain JDK processes: development, or a restricted user on Render
    supervise.ts          timeouts, output cap, guaranteed cleanup
    diagnostics.ts        javac text to editor markers
    limiter.ts            queue for concurrent runs
client/src/
  collab/
    session.ts            connection, reconnect, shared document, run state
    textBinding.ts        Monaco model <-> Y.Text
    editorController.ts   tabs, undo, remote cursors, error markers
    presence.ts hooks.ts  who is here; React bindings
  components/             Landing, Workspace, FileExplorer, CodeEditor, ConsolePanel
deploy/
  RENDER.md  render.Dockerfile   free hosting without a card
  HOSTING.md              your own server, step by step
  setup.sh                installs or updates a server
  compose.yml  Caddyfile  HTTPS proxy and app
```

## How it works

Each client has one WebSocket carrying three kinds of state:

| State | Owner | Method |
| --- | --- | --- |
| File tree and text | Everyone | Yjs CRDT, saved by the server |
| Names, tabs, cursors | Each client | Yjs awareness, gone when they leave |
| Runs, console, problems | Server | Ordered broadcast, replayed to late joiners |

Files are keyed by a random id and the path is just a property, so renaming never disturbs someone who is typing. Run uses the server's copy of the files. Edits and the run request travel on the same socket in order, so a run always includes what its starter just typed.

### Why a CRDT

| | Yjs (used here) | Versioned state or OT |
| --- | --- | --- |
| Simultaneous edits | Always converge, nobody's typing is dropped | Needs a transform function or rejects and retries |
| Offline edits | Merge on reconnect | Need a replay protocol |
| Cost | Keeps deletion metadata, so documents grow | Smaller state |
| Server | Can stay a simple relay | Must order every operation |

What a CRDT does **not** solve:

- **Meaning.** Two edits to one line both survive, but the merged line may not compile.
- **Unique names.** Two people can create `Foo.java` at once. The server then renames one to `Foo_2.java`.
- **Delete against edit.** Delete wins, and edits others were making to that file are lost. The UI asks before deleting.
- **Console order.** A CRDT is a poor fit for an append-only log, so the server owns the console.

### Autocomplete

Suggestions are worked out in each browser, so they cost the server nothing. `client/src/java/complete.ts` reads the project's files and an index of common Java 21 packages (`jdk.json`). It knows variables, types, generics and other files' classes, but it is not a compiler: complex expressions may get no suggestions, and errors still appear only when you run. Rebuild the index with `java client/tools/GenerateApiIndex.java 21 client/src/java/jdk.json`.

### Saves and backups

Typing is shared at once and kept on the server and in each browser. On top of that, a room keeps copies of every file to go back to, stored in its shared document apart from the live files:

- **Saves**, from the Save button or Ctrl+S. The newest 12 are kept.
- **Autosaves**, every 5 minutes while people edit, made by one browser for the whole room. The newest 8 are kept.
- **Named backups**, from the Backups tab. Up to 20, kept until someone deletes them.

Running a copy never touches the live files or their error markers. Restoring one saves the current files first. All of these live in the room, so download the ones that matter.

The start page lists rooms opened in that browser. If the server has lost a room, opening it from there still offers the browser's copy as a download.

### Packages

**New package** in the file list makes a package with its own runnable `Main`. A run compiles only the package of the class being run, plus packages its code mentions, so unfinished code in somebody else's package does not get in the way. `filesToRun` in `shared/java.ts` decides this.

### Sign-in and admins

Off unless `GOOGLE_CLIENT_ID` is set; [deploy/RENDER.md](deploy/RENDER.md) has the steps. Then every page, room request and WebSocket needs a Google account. `server/src/auth.ts` checks Google's signature itself and remembers the person for 30 days in a signed cookie that scripts cannot read.

Accounts in `ADMIN_EMAILS` get a Visitors tab with the email, display name and entry time of everyone who was in that room during the last 7 days. The server sends that list to admins only and it never enters the shared document. `server/src/people.ts` keeps it in `people.json` in `DATA_DIR`, and erases older visits. The sign-in page and `client/public/privacy.html` tell visitors about it; keep them true when changing this.

Admins can block an account from every room, which also disconnects it at once. Those blocks live in the same file, so on a host that loses its disk, such as Render's free plan, put lasting ones in `BLOCKED_EMAILS`. A block stops one Google account: someone with another account and a room link can still enter. Admins cannot be blocked.

Admins also get a Themes tab, whose buttons change the theme of everyone who is in that room at that moment. It is an ordinary theme change: people can click the logo again afterwards.

### Themes

Clicking the logo moves to the next theme: Windows XP (the one new visitors get), Hello Kitty, Goth, Country, Vaporwave, Matrix, Glacial, GameBoy, Steampunk, Ukiyo-e, then Blueprint. The choice is kept in that browser only. `client/src/themes.ts` lists them; each has

- colours, in `client/src/styles.css` (Goth's are the defaults) and, for code, in `client/src/monacoSetup.ts`
- artwork in `client/src/assets`: a looping video and its first frame, played by `client/src/background.ts`; for Matrix digital rain, drawn by `client/src/rain.ts` in the same font as the rest of that theme; for Country a painting, with leaves blown over it by `client/src/leaves.ts`; for Glacial a photo and for Steampunk a pixel city, with snow, fog and steam over them by `client/src/scenery.ts`; for GameBoy a pixel landscape; for Ukiyo-e Hokusai's Great Wave and for Blueprint a drafting grid; for Hello Kitty an animated GIF and a still for people who ask for less motion
- background sound, in `client/src/ambience.ts`
- key sounds, in `client/src/sounds.ts`
- a small surprise that turns up now and then, in `client/src/eggs`. `Eggs.tsx` says how often: the more it asks of people, the rarer it is

Glacial, GameBoy, Steampunk, Ukiyo-e and Blueprint have no sound files: `synths.ts` makes their key, button, Run and Clear sounds, and `music.ts` composes their background music in the browser. Ukiyo-e's is a new piece for koto in the manner of the 17th-century danmono, in hirajoshi tuning, with surf, a temple bell and a bush warbler.

| Theme | Surprise |
| --- | --- |
| Windows XP | Notey, a pixel notepad with a window of tips and jokes |
| Hello Kitty | Hearts and sweets rain down |
| Goth | A skeleton's hand waves. Click it, and it comes back with a golden key, which then stays in the settings |
| Country | A tumbleweed rolls by. Shoot it |
| Vaporwave | A statue drifts by. Click it to visit the place behind it |
| Matrix | A question about object-oriented Java, with three answers. After editing `questions.ts`, run `node client/tools/check-quiz.mjs` to check the answers with your JDK |
| Glacial | Icicles that slowly form along the top. Click to break them, or they fall |
| GameBoy | Nothing pops up: the tiny handheld in the settings opens a falling blocks game (`client/src/blocks`), with keys, buttons or swipes |
| Steampunk | A loose gear rolls by. It can be picked up and thrown |
| Ukiyo-e | An ink-drawn sea rises, and a great wave curls over Mount Fuji and breaks |
| Blueprint | Home-made models are let down on strings. They can be flicked |

Blueprint's models are drawn by the small 3D kit in `client/src/papercraft`. The pictures on the admins' theme buttons are in `client/src/assets/scenes`.

The settings turn surprises off. People who ask their device for less motion get only those that keep still.

**The place behind the statue** is a pixelated 3D scene in `client/src/dream`: a marble head under a striped sun, on a neon grid. It looks endless, but nobody gets further than 15 metres. Click the statue to go back. It lies over the page, so a room stays open underneath.

**White Noise** is hidden: click the logo on the start page 20 times, with no pause longer than 10 seconds. It is a white title page, and behind Start a small pixelated 3D house with an endless staircase outside. Everyone there is a white orb with a name tag. Leaving (the laptop, the Menu button or Q) shows how deep you went and offers to record it. The laptop shows the theme you came from, and using it zooms into its screen until that is the start page.

- `client/src/places` has what both 3D places share: walking, looking and loading models
- `client/src/whiteNoise` holds all of it, downloaded only when it is found: `world.ts` is the house and stairs, `game.ts` the walking and drawing (three.js), `connection.ts` the other players. The hum is in `ambience.ts`
- `server/src/whiteNoise.ts` is the shared world, at `/ws/white-noise`, behind the same sign-in. It sends nobody's email address, and counts steps no faster than an orb can run
- High scores are in `server/data/white-noise.json`. Each is signed with `SESSION_SECRET`, and visitors' browsers keep copies that fill the list again after a free server loses its disk. Changing the secret makes old copies worthless

Fonts come from [Fontsource](https://fontsource.org) under the SIL Open Font License. `matrix-rain.woff2` is the katakana cut out of M PLUS 1 Code.

The furniture and statues in `client/public/models` are [Poly Haven](https://polyhaven.com/models) scans, released under CC0. They were cut down to few triangles and small textures, which is all a pixelated picture shows.

The settings button at the top right (`client/src/components/SettingsMenu.tsx`) holds everything that is not needed all the time. On phones the code fills the screen: files open as a drawer, and the console folds down to its tabs.

`client/public/theme.js` sets the theme before the page is drawn, so the wrong one never flashes up.

The sliders in the settings set the ambience and the key sounds separately, from 0 to 100% (50% at first), and are remembered in that browser. Both go through one limiter, so overlapping sounds cannot clip.

Background sound fades out in hidden tabs. Browsers allow sound only after a click or key press, and the recordings are downloaded only then. Goth adds throat singing, made from oscillators, on the menu pages. Its wind is played slower and filtered, which makes it deeper and calmer.

All recordings are public domain or released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), then levelled and cut to repeat without a seam:

| File | Made from |
| --- | --- |
| `xp-music.mp3` | [Southwinds](https://freesound.org/s/818842/) by Johnmode, [frutiger aero ambient kinda chords](https://freesound.org/s/865976/) by namegirl, [Summer meadow](https://freesound.org/s/815552/) by richwise |
| `bubbles.mp3` | [Single Water Bubbles](https://freesound.org/s/395556/) by Kinoton |
| `kitty-music.mp3` | [Summer night piano solo](https://freesound.org/s/577844/), [Late Jazz Piano Pure](https://freesound.org/s/570349/) and [Love in the Bar](https://freesound.org/s/583527/) by szegvari, [Coffee Shop](https://freesound.org/s/403065/) by AwenAudio, [Quiet Cafe](https://freesound.org/s/437461/) by Anya_Media |
| `fur.mp3` | [Petting Long, Coarse Fur](https://freesound.org/s/584865/) by Kawgrim |
| `country-music.mp3` | [Shenandoah](https://commons.wikimedia.org/wiki/File:Shenandoah_-_United_States_Air_Force_Academy_Band.mp3) by the US Air Force Academy Band, [American Hoe Down Medley](https://commons.wikimedia.org/wiki/File:Turkey_in_the_Straw.ogg) by the US Air Force Strings, [Crickets and various insects](https://freesound.org/s/756303/) by Ailleurs |
| `guns.mp3` | [44 black powder](https://freesound.org/s/34708/) by Jon285, [Old Time Rifle](https://freesound.org/s/438581/) by craigsmith, [Glock shot 3x](https://freesound.org/s/855652/) by serøutōnin, [Revolver Shots](https://freesound.org/s/541818/) by Nox_Sound, [.38 with ricochet](https://freesound.org/s/148833/) and [ricochet](https://freesound.org/s/148840/) by cedarstudios, [bullet ricochet](https://freesound.org/s/30932/) by aust_paul |
| `vaporwave-music.mp3` | [Slow Afternoon](https://freesound.org/s/883530/) by caboodle.tools, slowed to 75% with tape wobble, chorus and reverb, [Shopping Mall Ambience](https://freesound.org/s/429068/) by leonelmail |
| `bass.mp3`, `matrix-music.mp3` | Synthesized for this site |
| `wind.mp3` | [Wind in Cottonwood Trees Utah](https://freesound.org/s/579250/) by Danjocross |

### The sandbox

Compiling and running use separate throwaway containers. Sources go in and class files come out through stdin and stdout, so nothing on the host is mounted. Each container has no network, a read-only root, small in-memory scratch space, a non-root user, no capabilities, and limits on memory, CPU and processes. The server enforces time and output limits, with a second timeout inside the container in case the server dies.

| Variable | Default | |
| --- | --- | --- |
| `SERVER_PORT`, `HOST` | `3001`, `127.0.0.1` | |
| `ALLOWED_ORIGINS` | `oops.localhost` and `localhost` on 5173 and 3001 | Comma separated |
| `ROOM_CODE` | | When set, needed to create a room. Also signs room links, so browsers can refill a room if the server loses its disk |
| `GOOGLE_CLIENT_ID` | | When set, everyone signs in with Google |
| `ADMIN_EMAILS` | | Comma separated. These accounts see visitors' email addresses |
| `BLOCKED_EMAILS` | | Comma separated. These accounts can never enter |
| `SESSION_SECRET` | random at each start | 32 or more characters; keeps people signed in across restarts |
| `TRUST_PROXY` | `0` | Reverse proxies in front |
| `DATA_DIR` | `server/data` | Saved rooms |
| `SANDBOX_RUNNER` | `docker` | `local` for development, `container` for Render |
| `JAVA_IMAGE` | `eclipse-temurin:21-jdk` | Needs `bash`, `tar` and coreutils |
| `SANDBOX_RUNTIME` | | For example `runsc` for gVisor |
| `COMPILE_TIMEOUT_MS`, `RUN_TIMEOUT_MS` | `20000`, `60000` | Time waiting for input counts |
| `SANDBOX_MEMORY_MB`, `SANDBOX_CPUS`, `SANDBOX_PIDS` | `256`, `1`, `128` | Per container |
| `MAX_OUTPUT_BYTES`, `MAX_CONCURRENT_RUNS` | `524288`, `4` | Extra runs queue |

## Security

**Do not expose the plain setups above to the internet.** `deploy/` covers a small site for friends: it adds HTTPS, gVisor, an access code, and a check that the sandbox works. The list below is for anything larger. In place already: the container limits above, an origin check, validated file paths, unguessable room links, caps on message size and rate, people per room, project size and output. Before going public:

1. **Move execution off the web host.** Access to the Docker socket is root on that machine, so a bug in the web server becomes a full compromise. Put `SandboxRunner` behind a small internal service on a dedicated host that holds no secrets.
2. **Use a stronger boundary.** Ordinary containers share the host kernel. Use gVisor (`SANDBOX_RUNTIME=runsc`) or Firecracker microVMs, run Docker rootless, and patch the kernel and images promptly.
3. **Add roles.** Sign-in is optional, and anyone who enters a room can edit, run and delete. Display names are not verified; only admins see whose account is behind one. Add owner, editor and viewer roles, link expiry, and audit logs of runs.
4. **Add quotas.** Limit runs per user and per address. Only room creation is limited per address today. Delete old rooms and cap total storage; nothing is deleted now.
5. **Terminate TLS** at a reverse proxy, set `ALLOWED_ORIGINS` to your exact domain.
6. **Pin images by digest**, scan them, and alert on timeouts, memory kills and queue length.

## Next steps

1. **Live errors and full code intelligence.** Run Eclipse JDT LS per active room in a sandbox, write the Yjs files to its workspace, and bridge LSP over a WebSocket to Monaco. It needs roughly 1 GB of memory per room, so start it on demand and stop it when idle. This is the biggest step towards feeling like Eclipse.
2. **Step debugging.** Start `java` with JDWP, attach Microsoft's `java-debug` adapter (it plugs into JDT LS) inside the sandbox, and speak DAP to the UI. Keep breakpoints as Yjs relative positions so they move with edits, and decide who controls stepping.
3. **Projects.** Maven or Gradle support through an allow-listed dependency proxy, since sandboxes have no network. Then JUnit results and zip import.
4. **History.** Automatic backups and a diff view.
5. **Scale.** Rooms live in one process. Route by room id, or share updates through Redis, and move snapshots to a database.
6. **Faster runs.** Keep a small pool of warm containers and reuse class files when sources have not changed.
