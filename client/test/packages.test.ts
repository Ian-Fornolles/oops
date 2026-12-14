import assert from "node:assert/strict";
import { test } from "node:test";
import { filesToRun, findMainClass, javaPackageError } from "../../shared/java.ts";

const file = (path: string, content: string) => ({ path, content });
const run = (main: string, files: { path: string; content: string }[]) => filesToRun(main, files).map((f) => f.path).sort();

test("package names", () => {
  for (const good of ["ian", "com.acme.game", "my_game2", "javafun"]) assert.equal(javaPackageError(good), null, good);
  for (const bad of ["", "1st", "a..b", ".a", "a b", "a-b", "com.new", "int", "java", "java.mine", "con", "../x", "a".repeat(200)]) {
    assert.ok(javaPackageError(bad), bad);
  }
});

test("a run takes its own package and what it mentions, however far", () => {
  const files = [
    file("Main.java", "public class Main { broken"),
    file("ian/Main.java", "package ian;\nimport tools.math.*;\nclass Main {}"),
    file("ian/Helper.java", "/* mine */ package ian; class Helper {}"),
    file("tools/math/Sum.java", "package tools.math; class Sum { text.Pad p; }"),
    file("text/Pad.java", "// pads\npackage text; public class Pad {}"),
    file("bea/Main.java", "package bea; class Main { broken"),
    file("tools/Other.java", "package tools; class Other { broken"),
  ];
  assert.deepEqual(run("ian.Main", files), ["ian/Helper.java", "ian/Main.java", "text/Pad.java", "tools/math/Sum.java"]);
  assert.deepEqual(run("bea.Main", files), ["bea/Main.java"]);
  assert.deepEqual(run("Main", files), ["Main.java"]);
});

test("names that only look alike are not mentions", () => {
  const files = [
    file("a/Main.java", "package a; class Main { my.ian.X x; String ianB; }"),
    file("ian/X.java", "package ian; broken"),
  ];
  assert.deepEqual(run("a.Main", files), ["a/Main.java"]);
});

test("the package comes from the source, and an unknown one runs everything", () => {
  const moved = [file("Main.java", "package x;\nclass Main {}"), file("B.java", "class B {}")];
  assert.deepEqual(run("x.Main", moved), ["Main.java"]);
  assert.deepEqual(run("gone.Main", moved), ["B.java", "Main.java"]);
});

test("a new package's program is recognised as runnable", () => {
  assert.equal(findMainClass("ian/Main.java", "package ian;\n\npublic class Main {\n  public static void main(String[] args) {}\n}"), "ian.Main");
});

test("hostile files do not stall it", () => {
  const started = performance.now();
  for (const content of ["/**/".repeat(200_000), "/*".repeat(400_000), "//\n".repeat(200_000), " ".repeat(800_000), "a.".repeat(300_000), "package ".repeat(100_000), "a".repeat(800_000)]) {
    run("x.Main", [file("x/Main.java", "package x; class Main {}"), file("B.java", content), file("x/C.java", `package x; ${content}`)]);
  }
  assert.ok(performance.now() - started < 3000, `${performance.now() - started} ms`);
});
