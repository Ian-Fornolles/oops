/** Java naming rules used by both the UI (to guide) and the server (to enforce). */

const IDENT = "[A-Za-z_$][A-Za-z0-9_$]*";
const FILE_PATH = new RegExp(`^(?:${IDENT}/)*${IDENT}\\.java$`);
const CLASS_NAME = new RegExp(`^${IDENT}(?:\\.${IDENT})*$`);
// Windows refuses these as file names, whatever the extension.
const RESERVED = /(?:^|\/)(?:con|prn|aux|nul|com\d|lpt\d)(?:\.java)?(?=\/|$)/i;

export const MAX_PATH_LENGTH = 160;

/** Returns a message describing what is wrong, or null when the path is usable. */
export function javaPathError(path: string): string | null {
  if (!path) return "Enter a file name, for example Main.java.";
  if (path.length > MAX_PATH_LENGTH) return `Keep the path under ${MAX_PATH_LENGTH} characters.`;
  if (!path.endsWith(".java")) return "The file name must end in .java.";
  if (!FILE_PATH.test(path)) return "Use letters, digits and _ only, with / between package folders.";
  if (RESERVED.test(path)) return "That name is reserved by Windows. Choose another.";
  return null;
}

// Words Java does not accept as a name.
const KEYWORDS = new Set(
  ("abstract assert boolean break byte case catch char class const continue default do double else enum extends final " +
    "finally float for goto if implements import instanceof int interface long native new package private protected " +
    "public return short static strictfp super switch synchronized this throw throws transient try void volatile while " +
    "true false null _").split(" "),
);

/** Like javaPathError, for a package name such as com.acme.game. */
export function javaPackageError(name: string): string | null {
  if (!name) return "Enter a package name, for example mygame.";
  if (!CLASS_NAME.test(name)) return "Use letters, digits and _ only, with . between parts. Parts cannot start with a digit.";
  const keyword = name.split(".").find((part) => KEYWORDS.has(part));
  if (keyword) return `"${keyword}" is a Java keyword. Choose another name.`;
  if (/^java(\.|$)/.test(name)) return "Java keeps names starting with java for itself. Choose another.";
  return javaPathError(`${name.replaceAll(".", "/")}/Main.java`);
}

export function isClassName(name: unknown): name is string {
  return typeof name === "string" && name.length <= MAX_PATH_LENGTH && CLASS_NAME.test(name);
}

/** Two paths that collide on a case-insensitive file system share a key. */
export const pathKey = (path: string) => path.toLowerCase();

/**
 * Fully qualified name of the class whose main method this file declares, or
 * null. A light scan, not a parser: javac and java still have the final word.
 */
export function findMainClass(path: string, source: string): string | null {
  const code = source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
    " ",
  );
  const mainAt = code.search(/\bvoid\s+main\s*\(/);
  if (mainAt < 0) return null;

  // The owner is the last top-level type opened before main.
  let depth = 0;
  let owner: string | null = null;
  const tokens = /[{}]|\b(?:class|record|enum|interface)\s+([A-Za-z_$][\w$]*)/g;
  for (let m = tokens.exec(code); m && m.index < mainAt; m = tokens.exec(code)) {
    if (m[0] === "{") depth++;
    else if (m[0] === "}") depth--;
    else if (depth === 0) owner = m[1];
  }
  owner ??= path.slice(path.lastIndexOf("/") + 1, -".java".length);
  const pkg = /\bpackage\s+([\w.$]+)\s*;/.exec(code)?.[1];
  return pkg ? `${pkg}.${owner}` : owner;
}

/** The package a file declares, or "". Steps over leading comments by hand: one pattern for it all could be made to run forever. */
function declaredPackage(source: string): string {
  let at = 0;
  for (;;) {
    while (/\s/.test(source[at] ?? "")) at++;
    if (source.startsWith("//", at)) at = source.indexOf("\n", at);
    else if (source.startsWith("/*", at)) at = source.indexOf("*/", at + 2) + 1;
    else break;
    if (at <= 0) return ""; // the comment never ends
    at++;
  }
  return /^package\s+([\w.$]+)\s*;/.exec(source.slice(at, at + 2 * MAX_PATH_LENGTH))?.[1] ?? "";
}

/**
 * The files needed to run `mainClass`: its own package, and every package mentioned from
 * there on. Leaving the rest out means broken code in somebody else's package does not
 * stop this one. Mentions are matched as text, so at worst a few files too many are kept.
 */
export function filesToRun<T extends { content: string }>(mainClass: string, files: T[]): T[] {
  const packages = new Map<string, T[]>();
  for (const file of files) {
    const name = declaredPackage(file.content);
    packages.set(name, [...(packages.get(name) ?? []), file]);
  }
  const home = mainClass.slice(0, Math.max(0, mainClass.lastIndexOf(".")));
  if (!packages.has(home)) return files;
  const needed = new Set([home]);
  // A set visits what is added while looping, so this follows mentions of mentions.
  for (const name of needed) {
    for (const file of packages.get(name)!) {
      // Also matches names without dots, so each stretch of text is read once.
      for (const [name] of file.content.matchAll(/[A-Za-z_$][\w$]*(?:\.[\w$*]+)*/g)) {
        const dotted = name.slice(0, 2 * MAX_PATH_LENGTH);
        // tools.math.Sum mentions tools.math, not tools.
        for (let end = dotted.length; end > 0; end = dotted.lastIndexOf(".", end - 1)) {
          const prefix = dotted.slice(0, end);
          if (!packages.has(prefix)) continue;
          needed.add(prefix);
          break;
        }
      }
    }
  }
  return files.filter((file) => needed.has(declaredPackage(file.content)));
}
