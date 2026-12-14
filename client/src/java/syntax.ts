/**
 * A tolerant reader for Java source that is being typed, so usually incomplete.
 * It finds tokens, written types and class outlines; it does not check anything.
 */

export interface Token {
  text: string;
  kind: "word" | "number" | "string" | "op";
  start: number;
  end: number;
}

export type Method = [name: string, params: string[], returns: string, isStatic: 0 | 1, isPrivate?: 0 | 1];
export type Field = [name: string, type: string, isStatic: 0 | 1, isPrivate?: 0 | 1];

/** A class outline. JDK classes come from jdk.json in this shape; project classes are read from source. */
export interface TypeInfo {
  /** Package */
  p: string;
  /** Kind */
  k: "class" | "abstract" | "interface" | "enum" | "annotation" | "record";
  /** Type parameters */
  t: string[];
  /** Supertypes */
  s: string[];
  m: Method[];
  f: Field[];
  /** Constructor parameter lists */
  c: string[][];
}

export interface ProjectType extends TypeInfo {
  name: string;
  /** Token positions of the body's braces. */
  open: number;
  close: number;
}

export const KEYWORDS = new Set(
  ("abstract assert boolean break byte case catch char class const continue default do double else enum extends final " +
    "finally float for goto if implements import instanceof int interface long native new package private protected " +
    "public return short static strictfp super switch synchronized this throw throws transient try void volatile while " +
    "true false null").split(" "),
);
const PRIMITIVES = new Set(["boolean", "byte", "char", "double", "float", "int", "long", "short", "void"]);
const MODIFIERS = new Set(
  "public private protected static final abstract native synchronized transient volatile strictfp default sealed".split(" "),
);

const TOKEN =
  /(\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|("""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$))|([A-Za-z_$][\w$]*)|(\d[\w.]*)|(->|::|\.\.\.|[^\s\w])/g;

/** Tokens without comments. `quiet` holds the spans of comments and text literals, where nothing should be suggested. */
export function tokenize(source: string): { tokens: Token[]; quiet: [number, number][] } {
  const tokens: Token[] = [];
  const quiet: [number, number][] = [];
  for (const m of source.matchAll(TOKEN)) {
    const start = m.index;
    const end = start + m[0].length;
    if (m[1] !== undefined) {
      // A line comment still covers the cursor sitting at its end.
      quiet.push([start, m[1].startsWith("//") || !m[1].endsWith("*/") ? end + 1 : end]);
      continue;
    }
    if (m[2] !== undefined) {
      const closed = m[2].length > 1 && m[2].endsWith(m[2][0]);
      quiet.push([start, closed ? end : end + 1]);
    }
    const kind = m[2] !== undefined ? "string" : m[3] !== undefined ? "word" : m[4] !== undefined ? "number" : "op";
    tokens.push({ text: m[0], kind, start, end });
  }
  return { tokens, quiet };
}

export const isName = (token: Token | undefined): token is Token & { kind: "word" } => token?.kind === "word" && !KEYWORDS.has(token.text);

const CLOSERS: Record<string, string> = { "(": ")", "[": "]", "{": "}", "<": ">" };

/** Index of the bracket closing the one at `open`, or the last token if it is never closed. */
export function matchForward(tokens: Token[], open: number): number {
  const opener = tokens[open].text;
  const closer = CLOSERS[opener];
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i].text === opener) depth++;
    else if (tokens[i].text === closer && --depth === 0) return i;
  }
  return tokens.length - 1;
}

export function matchBackward(tokens: Token[], close: number): number {
  const closer = tokens[close].text;
  const opener = Object.keys(CLOSERS).find((key) => CLOSERS[key] === closer)!;
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (tokens[i].text === closer) depth++;
    else if (tokens[i].text === opener && --depth === 0) return i;
  }
  return -1;
}

/** Reads a written type such as `Map<String, int[]>` at token `i`. Package names are dropped. */
export function readType(tokens: Token[], i: number): { type: string; next: number } | null {
  const first = tokens[i];
  if (first?.kind !== "word" || (KEYWORDS.has(first.text) && !PRIMITIVES.has(first.text))) return null;
  const parts = [first.text];
  let next = i + 1;
  while (tokens[next]?.text === "." && isName(tokens[next + 1])) {
    parts.push(tokens[next + 1].text);
    next += 2;
  }
  const classAt = parts.findIndex((part) => /^[A-Z]/.test(part));
  let type = (classAt > 0 ? parts.slice(classAt) : parts).join(".");

  if (tokens[next]?.text === "<") {
    const close = matchForward(tokens, next);
    const inside = tokens.slice(next + 1, close);
    if (tokens[close].text !== ">" || inside.some((t) => t.kind !== "word" && !/^[<>,.?&[\]]$/.test(t.text))) return null;
    const args: string[] = [];
    for (let at = next + 1; at < close; ) {
      let bound = "";
      if (tokens[at].text === "?") {
        bound = "?";
        at++;
        if (tokens[at].text === "extends" || tokens[at].text === "super") bound += ` ${tokens[at++].text} `;
      }
      const arg = bound === "?" ? null : readType(tokens, at);
      if (bound !== "?" && !arg) return null;
      args.push(bound + (arg?.type ?? ""));
      at = (arg?.next ?? at) + 1; // past the comma
    }
    type += `<${args.join(",")}>`;
    next = close + 1;
  }
  while (tokens[next]?.text === "[" && tokens[next + 1]?.text === "]") {
    type += "[]";
    next += 2;
  }
  if (tokens[next]?.text === "...") {
    type += "[]";
    next++;
  }
  return { type, next };
}

/** Splits tokens in [from, to) at top-level commas. */
export function splitArguments(tokens: Token[], from: number, to: number): [number, number][] {
  const parts: [number, number][] = [];
  let start = from;
  let depth = 0;
  for (let i = from; i < to; i++) {
    const { text } = tokens[i];
    if ("([{".includes(text)) depth++;
    else if (")]}".includes(text)) depth--;
    else if (text === "," && depth === 0) {
      parts.push([start, i]);
      start = i + 1;
    }
  }
  if (start < to) parts.push([start, to]);
  return parts;
}

export function packageOf(tokens: Token[]): string {
  if (tokens[0]?.text !== "package") return "";
  const end = tokens.findIndex((t) => t.text === ";");
  return tokens.slice(1, Math.max(1, end)).map((t) => t.text).join("");
}

/** Outlines of every class in a file, nested ones included, outermost first. */
export function readTypes(tokens: Token[]): ProjectType[] {
  const found: ProjectType[] = [];
  const pkg = packageOf(tokens);

  /** Reads a class whose name is at `i`. Returns the token after its body. */
  const readClass = (keyword: string, i: number, isAbstract: boolean): number => {
    const kind = keyword === "class" ? (isAbstract ? "abstract" : "class") : (keyword as TypeInfo["k"]);
    const type: ProjectType = { name: tokens[i].text, p: pkg, k: kind, t: [], s: [], m: [], f: [], c: [], open: 0, close: 0 };
    let at = i + 1;
    if (tokens[at]?.text === "<") {
      const close = matchForward(tokens, at);
      type.t = splitTypeParameters(at + 1, close);
      at = close + 1;
    }
    if (keyword === "record" && tokens[at]?.text === "(") {
      const close = matchForward(tokens, at);
      const components = readParameters(at + 1, close);
      type.c.push(components.map((c) => c.type));
      for (const c of components) {
        type.m.push([c.name, [], c.type, 0]);
        type.f.push([c.name, c.type, 0, 1]);
      }
      at = close + 1;
    }
    while (at < tokens.length && tokens[at].text !== "{") {
      const word = tokens[at].text;
      const supertype = word === "extends" || word === "implements" || word === "," ? readType(tokens, at + 1) : null;
      if (supertype) type.s.push(supertype.type);
      at = supertype?.next ?? at + 1;
    }
    if (at >= tokens.length) return at;
    if (kind === "enum") {
      type.s.push(`Enum<${type.name}>`);
      type.m.push(["values", [], `${type.name}[]`, 1], ["valueOf", ["String"], type.name, 1]);
    }
    if (kind === "record") type.s.push("Record");
    type.open = at;
    type.close = matchForward(tokens, at);
    found.push(type);
    readBody(type);
    return type.close + 1;
  };

  const splitTypeParameters = (from: number, to: number) =>
    splitArguments(tokens, from, to).map(([start]) => tokens[start].text);

  const readParameters = (from: number, to: number) =>
    splitArguments(tokens, from, to).flatMap(([start, end]) => {
      while (start < end && (tokens[start].text === "final" || tokens[start].text === "@")) start += tokens[start].text === "@" ? 2 : 1;
      const type = readType(tokens, start);
      return type && isName(tokens[type.next]) ? [{ type: type.type, name: tokens[type.next].text }] : [];
    });

  const readBody = (type: ProjectType) => {
    let i = type.open + 1;
    if (type.k === "enum") {
      while (i < type.close && tokens[i].text !== ";") {
        if (isName(tokens[i])) type.f.push([tokens[i].text, type.name, 1]);
        i++;
        while (tokens[i]?.text === "(" || tokens[i]?.text === "{") i = matchForward(tokens, i) + 1;
      }
    }
    while (i < type.close) {
      const modifiers = new Set<string>();
      for (; i < type.close; i++) {
        if (MODIFIERS.has(tokens[i].text)) modifiers.add(tokens[i].text);
        else if (tokens[i].text === "@" && tokens[i + 1]?.text !== "interface") {
          i++;
          if (tokens[i + 1]?.text === "(") i = matchForward(tokens, i + 1);
        } else break;
      }
      const token = tokens[i];
      if (!token || i >= type.close) return;
      const nested = classKeyword(i);
      if (nested) {
        i = readClass(token.text, i + 1, modifiers.has("abstract"));
        continue;
      }
      if (token.text === "{") {
        i = matchForward(tokens, i) + 1;
        continue;
      }
      if (token.text === "<") i = matchForward(tokens, i) + 1;
      // Interface members are public, and their fields static, without saying so.
      const isStatic = modifiers.has("static") ? 1 : 0;
      const isPrivate = modifiers.has("private") ? 1 : 0;
      if (tokens[i]?.text === type.name && tokens[i + 1]?.text === "(") {
        const close = matchForward(tokens, i + 1);
        type.c.push(readParameters(i + 2, close).map((p) => p.type));
        i = skipMember(close + 1, type.close);
        continue;
      }
      const written = readType(tokens, i);
      if (!written || !isName(tokens[written.next])) {
        i++;
        continue;
      }
      const name = tokens[written.next].text;
      i = written.next + 1;
      if (tokens[i]?.text === "(") {
        const close = matchForward(tokens, i);
        type.m.push([name, readParameters(i + 1, close).map((p) => p.type), written.type, isStatic, isPrivate]);
        i = skipMember(close + 1, type.close);
      } else {
        type.f.push([name, written.type, type.k === "interface" ? 1 : isStatic, isPrivate]);
        i = skipMember(i, type.close);
      }
    }
  };

  /** Moves past a method body, or past the semicolon ending a field. */
  const skipMember = (from: number, limit: number): number => {
    for (let i = from; i < limit; i++) {
      const { text } = tokens[i];
      if (text === ";") return i + 1;
      if (text === "(" || text === "[") i = matchForward(tokens, i);
      else if (text === "{") {
        const close = matchForward(tokens, i);
        if (tokens[close + 1]?.text !== ";" && tokens[close + 1]?.text !== "," && tokens[close + 1]?.text !== ".") return close + 1;
        i = close;
      }
    }
    return limit;
  };

  const classKeyword = (i: number): boolean => {
    const { text } = tokens[i];
    if (tokens[i - 1]?.text === "." || !isName(tokens[i + 1])) return false;
    if (text === "record") return tokens[i + 2]?.text === "(" || tokens[i + 2]?.text === "<";
    return text === "class" || text === "interface" || text === "enum";
  };

  for (let i = 0; i < tokens.length; ) {
    i = classKeyword(i) ? readClass(tokens[i].text, i + 1, tokens[i - 1]?.text === "abstract") : i + 1;
  }
  return found;
}
