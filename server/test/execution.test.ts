import assert from "node:assert/strict";
import { test } from "node:test";
import { findMainClass, javaPathError } from "../../shared/java.ts";
import { config } from "../src/config.ts";
import { parseDiagnostics } from "../src/execution/diagnostics.ts";
import { DockerRunner, dockerRunArgs } from "../src/execution/dockerRunner.ts";
import { Limiter } from "../src/execution/limiter.ts";
import { LocalRunner } from "../src/execution/localRunner.ts";
import type { SandboxRunner, SourceFile } from "../src/execution/types.ts";

const limits = { ...config.limits, compileTimeoutMs: 30_000, runTimeoutMs: 10_000, maxOutputBytes: 20_000 };
const main = (body: string, imports = ""): SourceFile[] => [
  { path: "Main.java", content: `${imports}\npublic class Main { public static void main(String[] a) throws Exception { ${body} } }` },
];

async function execute(runner: SandboxRunner, files: SourceFile[], mainClass = "Main", stdin = "") {
  const compiled = await runner.compile(files, new AbortController().signal);
  assert.ok(compiled.program, compiled.diagnostics);
  let stdout = "";
  let stderr = "";
  const handle = compiled.program.run(mainClass, (stream, text) => {
    if (stream === "stdout") stdout += text;
    else stderr += text;
  });
  handle.writeStdin(stdin);
  handle.closeStdin();
  const exit = await handle.done;
  await compiled.program.dispose();
  return { exit, stdout: stdout.replaceAll("\r\n", "\n"), stderr };
}

const docker = new DockerRunner({ image: config.javaImage, runtime: config.dockerRuntime, limits });
// On a server, a missing Docker must fail the checks instead of skipping them.
if (process.env.REQUIRE_DOCKER_TESTS) assert.equal(await docker.check(), null);
const container = new LocalRunner(limits, 10001);
if (process.env.REQUIRE_CONTAINER_TESTS) assert.equal(await container.check(), null);
for (const runner of [new LocalRunner(limits), container, docker]) {
  const skip = (await runner.check()) ?? false;

  test(`${runner.name} runner`, { skip }, async (t) => {
    await t.test("runs several files in packages, with stdin and UTF-8", async () => {
      const result = await execute(
        runner,
        [
          { path: "app/App.java", content: `package app; import lib.Greeter; import java.util.*;
            public class App { public static void main(String[] a) { System.out.println(Greeter.hi(new Scanner(System.in).nextLine())); } }` },
          { path: "lib/Greeter.java", content: `package lib; public class Greeter { public static String hi(String n) { return "héllo " + n + " ✓"; } }` },
        ],
        "app.App",
        "Zoë\n",
      );
      assert.equal(result.stdout, "héllo Zoë ✓\n");
      assert.equal(result.exit.exitCode, 0);
    });

    await t.test("reports compile errors with positions", async () => {
      const compiled = await runner.compile(
        [{ path: "Main.java", content: "public class Main {\n  int x = y;\n}\n" }],
        new AbortController().signal,
      );
      assert.equal(compiled.program, null);
      assert.equal(compiled.exit.exitCode, 1);
      const [problem] = parseDiagnostics(compiled.diagnostics);
      assert.deepEqual([problem.path, problem.line, problem.column, problem.severity], ["Main.java", 2, 11, "error"]);
      assert.match(problem.message, /cannot find symbol/);
    });

    await t.test("reports uncaught exceptions", async () => {
      const { exit, stderr } = await execute(runner, main(`throw new IllegalStateException("boom");`));
      assert.equal(exit.exitCode, 1);
      assert.match(stderr, /IllegalStateException: boom/);
    });

    await t.test("stops infinite loops at the time limit", async () => {
      const { exit } = await execute(runner, main("while (true) {}"));
      assert.equal(exit.reason, "timeout");
    });

    await t.test("stops output floods", async () => {
      const { exit, stdout } = await execute(runner, main(`while (true) System.out.println("spam");`));
      assert.equal(exit.reason, "output-limit");
      assert.ok(stdout.length <= limits.maxOutputBytes);
    });

    await t.test("caps the heap", async () => {
      const { exit, stderr } = await execute(
        runner,
        main("var l = new ArrayList<byte[]>(); while (true) l.add(new byte[1 << 20]);", "import java.util.*;"),
      );
      assert.ok(exit.outOfMemory || /OutOfMemoryError/.test(stderr));
    });
  });
}

test("container runner hides the server's secrets and kills strays", { skip: (await container.check()) ?? false }, async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const secretDir = await mkdtemp("/tmp/secret-"); // mode 700, owned by root
  await writeFile(`${secretDir}/room`, "secret");
  const { stdout } = await execute(
    container,
    main(
      `for (String f : new String[] { "/proc/${process.pid}/environ", "${secretDir}/room" }) {
         try { Files.readAllBytes(Path.of(f)); System.out.println("read"); } catch (IOException e) { System.out.println("denied"); }
       }
       new ProcessBuilder("setsid", "sleep", "987").start();
       System.out.println(new String(new ProcessBuilder("id", "-u").start().getInputStream().readAllBytes()).trim());`,
      "import java.io.*; import java.nio.file.*;",
    ),
  );
  await rm(secretDir, { recursive: true });
  assert.equal(stdout, "denied\ndenied\n10001\n");
  const { readdir, readFile } = await import("node:fs/promises");
  for (const pid of (await readdir("/proc")).filter((name) => /^\d+$/.test(name))) {
    const command = await readFile(`/proc/${pid}/cmdline`, "utf8").catch(() => "");
    assert.ok(!command.startsWith("sleep\x00987"), "a detached process survived its run");
  }
});

test("docker runner blocks network and file system writes", { skip: (await docker.check()) ?? false }, async () => {
  const { stdout } = await execute(
    docker,
    main(
      `try { new java.net.Socket("1.1.1.1", 53); System.out.println("net"); } catch (java.io.IOException e) { System.out.println("no net"); }
       try { new java.io.FileOutputStream("/etc/x"); System.out.println("fs"); } catch (java.io.IOException e) { System.out.println("no fs"); }`,
    ),
  );
  assert.equal(stdout, "no net\nno fs\n");
});

test("docker arguments keep every hardening flag", () => {
  const args = dockerRunArgs({ image: "img", runtime: "runsc", limits: config.limits }, "n", "script", ["x"]).join(" ");
  for (const flag of [
    "--network none", "--cap-drop ALL", "--security-opt no-new-privileges", "--read-only", "--user 10001:10001",
    "--memory 256m --memory-swap 256m", "--cpus 1", "--pids-limit 128", "--runtime runsc", "--pull never", "--rm",
  ]) assert.ok(args.includes(flag), flag);
  assert.ok(!/(^| )(-v|--volume|--mount|--privileged)/.test(args));
});

test("file paths that could escape the project are rejected", () => {
  for (const ok of ["Main.java", "com/acme/My_App1.java"]) assert.equal(javaPathError(ok), null);
  for (const bad of ["", "Main.txt", "../Main.java", "/Main.java", "a//B.java", "a\\B.java", "-J.java", "@x.java", "con.java", "aux/A.java", "C:/A.java", "A.java\n"]) {
    assert.notEqual(javaPathError(bad), null, bad);
  }
});

test("main classes are found, ignoring comments and strings", () => {
  const body = "{ public static void main(String[] a) {} }";
  assert.equal(findMainClass("Main.java", `public class Main ${body}`), "Main");
  assert.equal(findMainClass("x/App.java", `package x.y;\nclass Other {}\npublic class App ${body}`), "x.y.App");
  assert.equal(findMainClass("A.java", `class A { static class In { } public static void main(String... a) {} }`), "A");
  assert.equal(findMainClass("A.java", `class A { /* void main( */ String s = "void main("; }`), null);
});

test("limiter queues, releases in order, and honours aborts", async () => {
  const limiter = new Limiter(1);
  const signal = new AbortController().signal;
  const release = await limiter.acquire(signal);
  const abort = new AbortController();
  const aborted = limiter.acquire(abort.signal);
  let got = false;
  const next = limiter.acquire(signal).then((r) => ((got = true), r));
  abort.abort();
  await assert.rejects(aborted);
  assert.equal(got, false);
  release();
  (await next)();
  assert.equal(limiter.busy, false);
});
