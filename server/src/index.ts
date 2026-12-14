import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { DockerRunner } from "./execution/dockerRunner.ts";
import { LocalRunner } from "./execution/localRunner.ts";

if (config.runner === "local" && config.production) {
  console.error("Refusing to start: the local runner executes untrusted code without isolation. Use SANDBOX_RUNNER=docker in production.");
  process.exit(1);
}

if (config.runner === "container" && (config.roomCode?.length ?? 0) < 12) {
  console.error("Refusing to start: set ROOM_CODE to at least 12 characters. Without it, strangers could run programs here.");
  process.exit(1);
}

if (config.sessionSecret !== null && config.sessionSecret.length < 32) {
  console.error("Refusing to start: SESSION_SECRET must be at least 32 random characters. Anyone who guesses it can pose as an admin.");
  process.exit(1);
}
if (config.googleClientId !== null && config.sessionSecret === null) {
  console.warn("SESSION_SECRET is not set, so everyone has to sign in again whenever this server restarts.");
}
if (config.googleClientId === null && config.adminEmails.length) {
  console.warn("ADMIN_EMAILS has no effect without GOOGLE_CLIENT_ID.");
}

// Any unprivileged id that nothing else in the container uses.
const CONTAINER_USER = 10001;
const runner =
  config.runner === "docker"
    ? new DockerRunner({ image: config.javaImage, runtime: config.dockerRuntime, limits: config.limits })
    : new LocalRunner(config.limits, config.runner === "container" ? CONTAINER_USER : null);

const app = createApp(runner);
app.server.on("error", (err) => {
  console.error(err.message);
  process.exit(1);
});
app.server.listen(config.port, config.host, () => {
  console.log(`Server on http://${config.host}:${config.port}, running Java with the ${runner.name} runner`);
  if (config.runner === "local") {
    console.warn("WARNING: the local runner is not a sandbox. Anyone in a room can run any code as your user account.");
  }
});

// Find out about a missing JDK, daemon or image now, not on the first run.
void runner.check().then((problem) => console.log(problem ?? "Java runner is ready"));

let closing = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    void app.close().finally(() => process.exit(0));
  });
}
