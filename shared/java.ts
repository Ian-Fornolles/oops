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
