import type { Problem } from "../../../shared/protocol.ts";

/**
 * Turns javac text into editor markers. A diagnostic looks like:
 *
 *   com/acme/App.java:7: error: cannot find symbol
 *           foo();
 *           ^
 *     symbol:   method foo()
 */
export function parseDiagnostics(text: string): Problem[] {
  const problems: Problem[] = [];
  let current: Problem | null = null;
  for (const line of text.split(/\r?\n/)) {
    const head = /^(\S+\.java):(\d+): (?:(error|warning): )?(.*)$/.exec(line);
    if (head) {
      current = {
        path: head[1].replaceAll("\\", "/"),
        line: Number(head[2]),
        column: 1,
        severity: head[3] === "warning" ? "warning" : "error",
        message: head[4].replace(/^\[\w[\w-]*\] /, ""),
      };
      problems.push(current);
    } else if (current && /^\s*\^\s*$/.test(line)) {
      current.column = line.indexOf("^") + 1;
    } else if (current && /^ {2}(symbol|location|required|found|reason): /.test(line)) {
      current.message += `\n${line.trim().replace(/\s{2,}/g, " ")}`;
    }
  }
  return problems;
}
