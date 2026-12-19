// Checks the quiz in src/eggs/questions.ts with the JDK on your PATH: node client/tools/check-quiz.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { QUESTIONS } from "../src/eggs/questions.ts";

const run = ({ types = "", main = "" }) => {
  const dir = mkdtempSync(path.join(tmpdir(), "quiz-"));
  try {
    writeFileSync(path.join(dir, "Main.java"), `${types}\npublic class Main { public static void main(String[] args) {\n${main}\n} }\n`);
    execFileSync("javac", ["Main.java"], { cwd: dir, stdio: "pipe" });
    return { compiles: true, output: execFileSync("java", ["-cp", dir, "Main"], { encoding: "utf8" }) };
  } catch (err) {
    return { compiles: false, output: String(err.stderr) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

let wrong = 0;
const expect = (is, what) => {
  if (!is) wrong++;
  console.log(is ? "ok   " : "WRONG", what);
};
for (const [i, { ask, types, main, choices }] of QUESTIONS.entries()) {
  const name = `${i + 1}. ${ask}`;
  const code = `${types ?? ""}${main ?? ""}`;
  if (!code) continue;
  if (code.includes("____")) {
    const fill = (word) => ({ types: types?.replace("____", word), main: main?.replace("____", word) });
    expect(run(fill(choices[0])).compiles, name);
    for (const word of choices.slice(1)) if (run(fill(word)).compiles) console.log("      also compiles:", word);
  } else if (ask.startsWith("Why")) expect(!run({ types, main }).compiles, name);
  else {
    const { output } = run({ types, main });
    expect(output === choices[0], `${name} ${JSON.stringify(output)}`);
  }
}
process.exitCode = wrong ? 1 : 0;
