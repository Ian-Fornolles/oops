import {
  isName, KEYWORDS, matchBackward, matchForward, packageOf, readType, readTypes, splitArguments, tokenize,
  type Field, type Method, type ProjectType, type Token, type TypeInfo,
} from "./syntax.ts";

export type Jdk = Record<string, TypeInfo>;

export interface Suggestion {
  label: string;
  /** Shown after the label, such as a parameter list. */
  signature?: string;
  detail: string;
  kind: "method" | "field" | "variable" | "class" | "interface" | "enum" | "keyword" | "snippet" | "constant";
  insert: string;
  /** True when `insert` uses $1-style tab stops. */
  isSnippet?: boolean;
  /** Lower comes first. */
  rank: number;
  addImport?: { at: number; text: string };
}

export interface Completion {
  /** Where the text being replaced begins. */
  from: number;
  items: Suggestion[];
}

interface Value {
  type: string;
  /** The expression names a class rather than an object. */
  isStatic: boolean;
}

interface Variable {
  name: string;
  type: () => string | null;
}

const BOXES: Record<string, string> = {
  int: "Integer", long: "Long", double: "Double", float: "Float", char: "Character", boolean: "Boolean", byte: "Byte", short: "Short",
};

const STATEMENTS: [string, string, string][] = [
  ["sout", "System.out.println($1);", "Print a line"],
  ["souf", 'System.out.printf("$1%n"$2);', "Print with a format"],
  ["serr", "System.err.println($1);", "Print an error line"],
  ["fori", "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t$0\n}", "Counting loop"],
  ["foreach", "for (${1:var} ${2:item} : ${3:items}) {\n\t$0\n}", "Loop over items"],
  ["while", "while (${1:condition}) {\n\t$0\n}", "While loop"],
  ["if", "if (${1:condition}) {\n\t$0\n}", "If statement"],
  ["ifelse", "if (${1:condition}) {\n\t$2\n} else {\n\t$0\n}", "If and else"],
  ["switch", "switch (${1:value}) {\n\tcase ${2:option} -> $3;\n\tdefault -> $0;\n}", "Switch"],
  ["trycatch", "try {\n\t$1\n} catch (${2:Exception} ${3:e}) {\n\t$0\n}", "Try and catch"],
];
const MEMBERS: [string, string, string][] = [
  ["main", "public static void main(String[] args) {\n\t$0\n}", "Main method"],
  ["psvm", "public static void main(String[] args) {\n\t$0\n}", "Main method"],
  ["tostring", "@Override\npublic String toString() {\n\treturn $0;\n}", "toString method"],
];
const STATEMENT_KEYWORDS =
  "boolean break byte case catch char continue default do double else false final finally float for if instanceof int long new null return short super switch this throw true try var while yield".split(" ");
const MEMBER_KEYWORDS =
  "abstract boolean byte char class double enum extends final float implements int interface long private protected public record short static synchronized throws void".split(" ");
const FILE_KEYWORDS = "abstract class enum extends final implements import interface package public record".split(" ");

/**
 * Suggestions for the cursor at `offset` of the file at `path`.
 * `files` holds every project file, so other people's classes are known too.
 */
export function complete(path: string, offset: number, files: Map<string, string>, jdk: Jdk): Completion | null {
  const source = files.get(path) ?? "";
  const from = offset - /[\w$]*$/.exec(source.slice(0, offset))![0].length;
  const { tokens, quiet } = tokenize(source);
  if (/\d/.test(source[from] ?? "") || quiet.some(([start, end]) => offset > start && offset < end)) return null;
  return new Analysis(path, source, tokens, from, offset, files, jdk).run();
}

class Analysis {
  private readonly source: string;
  /** The whole file, and how many of its tokens lie before the word being typed. */
  private readonly tokens: Token[];
  private readonly cut: number;
  private readonly from: number;
  private readonly offset: number;
  private readonly jdk: Jdk;
  private readonly project = new Map<string, ProjectType>();
  private readonly own: ProjectType[];
  private readonly pkg: string;
  private variables: Variable[] = [];
  private enclosing: ProjectType[] = [];
  private depth = 0; // guards against endless inference in odd code

  constructor(path: string, source: string, tokens: Token[], from: number, offset: number, files: Map<string, string>, jdk: Jdk) {
    this.source = source;
    this.tokens = tokens;
    this.from = from;
    this.offset = offset;
    this.jdk = jdk;
    const cut = tokens.findIndex((t) => t.start >= from);
    this.cut = cut < 0 ? tokens.length : cut;
    this.pkg = packageOf(tokens);
    this.own = readTypes(tokens);
    for (const [other, text] of files) {
      if (other !== path) for (const type of readTypes(tokenize(text).tokens)) this.project.set(type.name, type);
    }
    for (const type of this.own) this.project.set(type.name, type);
  }

  run(): Completion | null {
    const { tokens, cut } = this;
    const before = tokens[cut - 1];
    const items = new Map<string, Suggestion>();
    const add = (item: Suggestion) => {
      const key = `${item.label}${item.signature ?? ""}`;
      const existing = items.get(key);
      if (!existing || existing.rank > item.rank) items.set(key, item);
    };

    const statement = this.statementStart();
    if (tokens[statement]?.text === "import" && statement < cut) return this.imports(statement);
    if (tokens[statement]?.text === "package" && statement < cut) return null;

    if (before?.text === "." || before?.text === "::") {
      this.scan();
      const value = this.evaluateEndingAt(cut - 1);
      if (value) this.addMembers(value, before.text === "::", add);
      return { from: this.from, items: [...items.values()] };
    }
    if (before?.text === "@") {
      for (const [name, type] of Object.entries(this.jdk)) {
        if (type.k === "annotation") add({ label: name, detail: type.p, kind: "interface", insert: name, rank: 1, ...this.importOf(name, type) });
      }
      return { from: this.from, items: [...items.values()] };
    }
    // After a type or a class keyword comes a new name, which only the author knows.
    if (this.isNaming()) return null;

    this.scan();
    const typed = this.offset > this.from;
    const isNew = before?.text === "new";
    const inMethod = this.enclosing.length > 0 && !this.atClassLevel();
    if (!isNew && inMethod) {
      this.variables.forEach((v, i) =>
        add({ label: v.name, detail: v.type() ?? "", kind: "variable", insert: v.name, rank: 10 - i / 1000 }));
      this.enclosing.forEach((type, level) => this.addOwnMembers(type, level, add));
      for (const [label, insert, detail] of STATEMENTS) add({ label, insert, detail, kind: "snippet", isSnippet: true, rank: 30 });
    }
    if (!isNew && this.enclosing.length > 0 && !inMethod) {
      for (const [label, insert, detail] of MEMBERS) add({ label, insert, detail, kind: "snippet", isSnippet: true, rank: 20 });
    }
    if (!isNew) {
      const keywords = inMethod ? STATEMENT_KEYWORDS : this.enclosing.length ? MEMBER_KEYWORDS : FILE_KEYWORDS;
      for (const word of keywords) add({ label: word, detail: "", kind: "keyword", insert: word, rank: 40 });
    }
    if (typed || isNew) this.addTypes(isNew, add);
    return { from: this.from, items: [...items.values()] };
  }

  // ------------------------------------------------------------- where are we

  private statementStart(): number {
    let i = this.cut;
    while (i > 0 && !";{}".includes(this.tokens[i - 1].text)) i--;
    return i;
  }

  private isNaming(): boolean {
    const before = this.tokens[this.cut - 1];
    if (!before) return false;
    if (["class", "interface", "enum", "record", "package"].includes(before.text)) return true;
    if (BOXES[before.text] || before.text === "void" || before.text === "var") return true;
    if (isName(before)) return /^[A-Z]/.test(before.text) && !["extends", "implements"].includes(this.tokens[this.cut - 2]?.text ?? "");
    if (before.text === "]") return this.tokens[this.cut - 2]?.text === "[";
    if (before.text === ">") {
      const open = matchBackward(this.tokens.slice(0, this.cut), this.cut - 1);
      return open > 0 && readType(this.tokens, open - 1)?.next === this.cut;
    }
    return false;
  }

  private atClassLevel(): boolean {
    return this.innermostBrace === this.enclosing[0]?.open;
  }
  private innermostBrace = -1;

  /** Walks the code before the cursor, keeping only variables still in scope. */
  private scan() {
    const { tokens, cut } = this;
    this.enclosing = this.own.filter((t) => t.open < cut && t.close >= cut).sort((a, b) => b.open - a.open);
    // An unclosed file: the last token is inside whatever is still open.
    if (!this.enclosing.length) this.enclosing = this.own.filter((t) => t.open < cut && t.close === tokens.length - 1 && tokens[t.close].text !== "}").reverse();

    let parens = 0;
    let pending: Variable[] = []; // parameters and loop variables, waiting for their block
    const blocks: { variables: Variable[]; parens: number; open: number }[] = [{ variables: [], parens: 0, open: -1 }];
    const declare = (variable: Variable) => (parens > 0 ? pending : blocks[blocks.length - 1].variables).push(variable);

    for (let i = 0; i < cut; i++) {
      const { text } = tokens[i];
      if (text === "{") {
        blocks.push({ variables: pending, parens, open: i });
        pending = [];
        parens = 0;
      } else if (text === "}" && blocks.length > 1) {
        parens = blocks.pop()!.parens;
        if (!parens) pending = [];
      } else if (text === "(") parens++;
      else if (text === ")") parens = Math.max(0, parens - 1);
      else if (text === ";" && !parens) pending = [];
      else if (text === "->") this.lambdaParameters(i).forEach((v) => pending.push(v));
      else if (tokens[i].kind === "word" && ![".", "new", "::", "@", "import", "package", "extends", "implements", "throws", "class", "interface", "enum", "record"].includes(tokens[i - 1]?.text ?? "")) {
        const written = readType(tokens, i);
        const name = written && tokens[written.next];
        if (!written || !isName(name!) || written.next >= cut) continue;
        const after = tokens[written.next + 1]?.text ?? "";
        const isPattern = tokens[i - 1]?.text === "instanceof";
        if (!isPattern && !["=", ";", ":", ",", ")", "["].includes(after)) continue;
        const valueAt = written.next + 2;
        const type =
          written.type !== "var" ? () => written.type
          : after === "=" ? () => this.evaluate(valueAt, this.endOfExpression(valueAt))
          : after === ":" ? () => this.elementOf(this.evaluate(valueAt, this.endOfExpression(valueAt)))
          : () => null;
        declare({ name: name.text, type });
        i = written.next;
      }
    }
    this.innermostBrace = blocks[blocks.length - 1].open;
    // Innermost first, so a nearer declaration hides an outer one.
    this.variables = [...pending.reverse(), ...blocks.reverse().flatMap((b) => b.variables.reverse())];
  }

  private endOfExpression(from: number): number {
    for (let i = from; i < this.tokens.length; i++) {
      const { text } = this.tokens[i];
      if ("([{".includes(text)) i = matchForward(this.tokens, i);
      else if (";,)}".includes(text)) return i;
    }
    return this.tokens.length;
  }

  // ------------------------------------------------------------------- types

  private lookup(name: string): TypeInfo | null {
    const simple = name.slice(name.lastIndexOf(".") + 1);
    const project = this.project.get(simple);
    if (project) return project;
    if (Object.hasOwn(this.jdk, name)) return this.jdk[name];
    // `Entry` after importing java.util.Map.Entry
    const nested = Object.keys(this.jdk).find((key) => key.endsWith(`.${name}`));
    return nested ? this.jdk[nested] : null;
  }

  /** Every member of a type with type parameters filled in, nearest class first. */
  private membersOf(type: string): { methods: { m: Method; level: number }[]; fields: { f: Field; level: number }[] } {
    const methods: { m: Method; level: number }[] = [];
    const fields: { f: Field; level: number }[] = [];
    if (type.endsWith("[]")) {
      fields.push({ f: ["length", "int", 0], level: 0 });
      return { methods, fields };
    }
    const seen = new Set<string>();
    let layer = [type];
    for (let level = 0; layer.length && level < 12; level++) {
      const next: string[] = [];
      for (const current of layer) {
        const { name, args } = parseType(current);
        const info = this.lookup(name);
        if (!info || seen.has(name)) continue;
        seen.add(name);
        const bound = new Map(info.t.map((param, i) => [param, args[i] ?? "Object"]));
        // Raw or diamond types: leave parameters unknown instead of guessing.
        const fill = (text: string) => (args.length ? substitute(text, bound) : text);
        for (const [n, params, returns, s, p] of info.m) methods.push({ m: [n, params.map(fill), fill(returns), s, p], level });
        for (const [n, t, s, p] of info.f) fields.push({ f: [n, fill(t), s, p], level });
        next.push(...info.s.map(fill));
      }
      layer = next;
      if (!layer.length && !seen.has("Object") && seen.size) layer = ["Object"];
    }
    return { methods, fields };
  }

  private elementOf(type: string | null): string | null {
    if (!type) return null;
    if (type.endsWith("[]")) return type.slice(0, -2);
    const iterator = this.membersOf(type).methods.find(({ m }) => m[0] === "iterator" && !m[1].length);
    return iterator ? (parseType(iterator.m[2]).args[0] ?? null) : null;
  }

  // ------------------------------------------------------------- expressions

  private evaluate(from: number, to: number): string | null {
    if (from >= to || this.depth > 20) return null;
    this.depth++;
    try {
      const value = this.evaluateEndingAt(to, from);
      if (value) return value.isStatic ? null : value.type;
      if (this.tokens[from].text === "(") {
        const cast = readType(this.tokens, from + 1);
        if (cast && this.tokens[cast.next]?.text === ")") return cast.type;
      }
      const inside = this.tokens.slice(from, to);
      if (inside.some((t) => t.kind === "string" && t.text[0] === '"') && inside.some((t) => t.text === "+")) return "String";
      return null;
    } finally {
      this.depth--;
    }
  }

  /**
   * Type of the expression like `a.b(c)[0]` that ends just before token `end`.
   * With `mustStartAt`, null unless the expression begins exactly there.
   */
  private evaluateEndingAt(end: number, mustStartAt?: number): Value | null {
    const { tokens } = this;
    let i = end - 1;
    let indexed = 0;
    while (tokens[i]?.text === "]") {
      indexed++;
      i = matchBackward(tokens, i) - 1;
    }
    const value = this.evaluateLink(i, mustStartAt);
    if (!value) return null;
    for (; indexed; indexed--) {
      if (!value.type.endsWith("[]")) return null;
      value.type = value.type.slice(0, -2);
    }
    return value;
  }

  /** Evaluates the last link of a chain, whose final token is `i`, after the links before it. */
  private evaluateLink(i: number, mustStartAt?: number): Value | null {
    const { tokens } = this;
    const token = tokens[i];
    if (!token) return null;
    const startsHere = (at: number) => mustStartAt === undefined || at === mustStartAt;
    const object = (type: string | null): Value | null => (type ? { type, isStatic: false } : null);

    if (token.kind === "string") return startsHere(i) ? object(token.text[0] === '"' ? "String" : "char") : null;
    if (token.kind === "number") return startsHere(i) ? object(/^0x/i.test(token.text) ? "int" : /l$/i.test(token.text) ? "long" : /[.fde]/i.test(token.text) ? "double" : "int") : null;

    if (token.text === ")") {
      const open = matchBackward(tokens, i);
      if (open < 0) return null;
      const created = this.creationBefore(open);
      if (created) return startsHere(created.at) ? object(created.type) : null;
      const name = tokens[open - 1];
      if (!isName(name) && name?.text !== "this" && name?.text !== "super") return startsHere(open) ? object(this.evaluate(open + 1, i)) : null;

      const args = splitArguments(tokens, open + 1, i);
      if (tokens[open - 2]?.text === ".") {
        const target = this.evaluateEndingAt(open - 2, mustStartAt);
        return target && object(this.callType(target.type, name.text, args, target.isStatic));
      }
      if (!startsHere(open - 1)) return null;
      for (const type of this.enclosing) {
        const returns = this.callType(selfType(type), name.text, args, false);
        if (returns) return object(returns);
      }
      return null;
    }

    if (token.text === "this") return startsHere(i) && this.enclosing[0] ? object(selfType(this.enclosing[0])) : null;
    if (token.text === "super") return startsHere(i) && this.enclosing[0] ? object(this.enclosing[0].s[0] ?? "Object") : null;
    if (token.text === "true" || token.text === "false") return startsHere(i) ? object("boolean") : null;
    if (token.text === "}" || token.text === ">") {
      // new int[] { 1, 2 }
      const open = token.text === "}" ? matchBackward(tokens, i) : -1;
      const created = open > 0 ? this.creationBefore(open) : null;
      return created && startsHere(created.at) ? object(created.type) : null;
    }
    if (!isName(token)) return null;

    if (tokens[i - 1]?.text === ".") {
      const target = this.evaluateEndingAt(i - 1, mustStartAt);
      if (target) {
        const nested = `${parseType(target.type).name}.${token.text}`;
        if (target.isStatic && Object.hasOwn(this.jdk, nested)) return { type: nested, isStatic: true };
        const field = this.membersOf(target.type).fields.find(({ f }) => f[0] === token.text);
        if (field) return object(field.f[1]);
      }
      // A qualified name such as java.util.List
      return this.lookup(token.text) && /^[A-Z]/.test(token.text) ? { type: token.text, isStatic: true } : null;
    }
    if (!startsHere(i)) return null;
    const variable = this.variables.find((v) => v.name === token.text);
    if (variable) {
      if (this.depth > 20) return null;
      this.depth++;
      const type = variable.type();
      this.depth--;
      return object(type);
    }
    for (const type of this.enclosing) {
      const field = this.membersOf(selfType(type)).fields.find(({ f }) => f[0] === token.text);
      if (field) return object(field.f[1]);
    }
    return this.lookup(token.text) ? { type: token.text, isStatic: true } : null;
  }

  /** Recognises `new Type<...>` or `new int[n]` ending just before token `open`. */
  private creationBefore(open: number): { type: string; at: number } | null {
    for (let i = open - 1; i >= 0 && i > open - 40; i--) {
      const { text, kind } = this.tokens[i];
      if (text === "new") {
        const created = readType(this.tokens, i + 1);
        return created?.next === open ? { type: created.type.replace("<>", ""), at: i } : null;
      }
      if (kind !== "word" && !/^[<>,.?&[\]]$/.test(text)) return null;
    }
    return null;
  }

  private callType(target: string, name: string, args: [number, number][], isStatic: boolean): string | null {
    const named = this.membersOf(target).methods.filter(({ m }) => m[0] === name && (!isStatic || m[3]));
    const match =
      named.find(({ m }) => m[1].length === args.length) ??
      named.find(({ m }) => m[1].at(-1)?.endsWith("...")) ??
      named[0];
    if (!match) return null;
    const [, params, returns] = match.m;
    if (returns === "void") return null;
    // Infer a method's own type variable from a plain argument: List.of("a") is a List<String>.
    const bound = new Map<string, string>();
    params.forEach((param, i) => {
      const variable = /^([A-Z]\d?)(\.\.\.)?$/.exec(param)?.[1];
      const argument = variable && !bound.has(variable) && args[i] ? this.evaluate(...args[i]) : null;
      if (variable && argument) bound.set(variable, BOXES[argument] ?? argument);
    });
    return substitute(returns, bound);
  }

  /** Parameters of the lambda whose arrow is at `arrow`, typed from the method it is passed to. */
  private lambdaParameters(arrow: number): Variable[] {
    const { tokens } = this;
    const hasParens = tokens[arrow - 1]?.text === ")";
    const start = hasParens ? matchBackward(tokens, arrow - 1) : arrow - 1;
    if (start < 0 || (!hasParens && !isName(tokens[start]))) return [];
    const names = hasParens ? splitArguments(tokens, start + 1, arrow - 1).filter(([a, b]) => b - a === 1).map(([a]) => a) : [start];
    const types = () => {
      let open = start - 1;
      let argument = 0;
      for (; open >= 0 && tokens[open].text !== "("; open--) {
        if (")]}".includes(tokens[open].text)) open = matchBackward(tokens, open);
        else if (tokens[open].text === ",") argument++;
        else if (";{".includes(tokens[open].text)) return [];
        if (open < 0) return [];
      }
      if (tokens[open - 2]?.text !== "." || !isName(tokens[open - 1])) return [];
      const target = this.evaluateEndingAt(open - 2);
      if (!target) return [];
      for (const { m } of this.membersOf(target.type).methods) {
        if (m[0] !== tokens[open - 1].text || !m[1][argument]) continue;
        // A functional interface's one abstract method is listed first in the index.
        const callback = this.membersOf(m[1][argument]).methods.find(({ m: c, level }) => !c[3] && (level === 0 || c[1].length));
        if (callback && callback.m[1].length === names.length) return callback.m[1];
      }
      return [];
    };
    return names.map((at, i) => ({ name: tokens[at].text, type: () => types()[i] ?? null }));
  }

  // ------------------------------------------------------------- suggestions

  private addMembers(value: Value, isReference: boolean, add: (item: Suggestion) => void) {
    const { name } = parseType(value.type);
    const isOwn = this.enclosing.some((type) => type.name === name);
    const { methods, fields } = this.membersOf(value.type);
    for (const { f, level } of fields) {
      if (isReference || Boolean(f[2]) !== value.isStatic || (f[3] && !isOwn)) continue;
      add({ label: f[0], detail: f[1], kind: f[2] ? "constant" : "field", insert: f[0], rank: level });
    }
    const overridden = new Set<string>();
    for (const { m, level } of methods) {
      if ((Boolean(m[3]) !== value.isStatic && !isReference) || (m[4] && !isOwn)) continue;
      // Interfaces' static methods are not inherited, and an override hides what it replaces.
      const key = `${m[0]}/${m[1].length}/${m[1].join()}`;
      if ((m[3] && level > 0) || overridden.has(key)) continue;
      overridden.add(key);
      const basic = ["wait", "notify", "notifyAll", "getClass", "hashCode", "equals"].includes(m[0]);
      add(isReference ? { label: m[0], detail: m[2], kind: "method", insert: m[0], rank: level } : this.method(m, basic ? 50 : level));
    }
    if (value.isStatic) {
      const prefix = `${name}.`;
      for (const [key, type] of Object.entries(this.jdk)) {
        if (key.startsWith(prefix) && !key.slice(prefix.length).includes(".")) {
          add({ label: key.slice(prefix.length), detail: type.p, kind: kindOf(type), insert: key.slice(prefix.length), rank: 5 });
        }
      }
      add(isReference ? { label: "new", detail: "constructor", kind: "keyword", insert: "new", rank: 20 } : { label: "class", detail: "Class", kind: "keyword", insert: "class", rank: 60 });
    }
  }

  private addOwnMembers(type: ProjectType, level: number, add: (item: Suggestion) => void) {
    const { methods, fields } = this.membersOf(selfType(type));
    for (const { f, level: up } of fields) add({ label: f[0], detail: f[1], kind: "field", insert: f[0], rank: 11 + level + up / 10 });
    for (const { m, level: up } of methods) {
      if (up === 0 || this.project.has(type.s[0])) add(this.method(m, 12 + level + up / 10));
    }
  }

  private method([name, params, returns]: Method, rank: number): Suggestion {
    const called = this.source[this.offset] === "(";
    return {
      label: name,
      signature: `(${params.join(", ")})`,
      detail: returns,
      kind: "method",
      insert: called ? name : params.length ? `${escapeSnippet(name)}($1)$0` : `${escapeSnippet(name)}()`,
      isSnippet: !called,
      rank: rank + params.length / 100, // simplest overload first
    };
  }

  private addTypes(isNew: boolean, add: (item: Suggestion) => void) {
    const called = this.source[this.offset] === "(" || this.source[this.offset] === "<";
    const offer = (name: string, type: TypeInfo, rank: number) => {
      if (type.k === "annotation" || (isNew && (type.k === "interface" || type.k === "abstract" || type.k === "enum"))) return;
      if (isNew && Object.hasOwn(this.jdk, name) && type === this.jdk[name] && !type.c.length) return;
      const creates = isNew && !called;
      const hasArguments = type.c.some((params) => params.length);
      add({
        label: name,
        detail: type.p || "this project",
        kind: kindOf(type),
        insert: creates ? `${escapeSnippet(name)}${type.t.length ? "<>" : ""}(${hasArguments ? "$1" : ""})$0` : name,
        isSnippet: creates,
        rank,
        ...this.importOf(name, type),
      });
    };
    for (const [name, type] of this.project) offer(name, type, 15);
    for (const [name, type] of Object.entries(this.jdk)) {
      // Everyday packages before specialised ones; exceptions after both.
      const common = type.p === "java.lang" || type.p === "java.util" ? 0 : 2;
      if (!this.project.has(name)) offer(name, type, 20 + common + (/(Exception|Error)$/.test(name) ? 5 : 0));
    }
  }

  /** The import a type needs, unless it is already visible. */
  private importOf(name: string, type: TypeInfo): Pick<Suggestion, "addImport"> {
    if (!type.p || type.p === "java.lang" || type.p === this.pkg) return {};
    const outer = name.split(".")[0];
    const { tokens } = this;
    let after = tokens[0]?.text === "package" ? tokens.find((t) => t.text === ";") : undefined;
    let hasImports = false;
    for (let i = 0; i < tokens.length && tokens[i].text !== "{"; i++) {
      if (tokens[i].text !== "import") continue;
      const end = tokens.findIndex((t, at) => at > i && t.text === ";");
      if (end < 0) return {};
      const imported = tokens.slice(i + 1, end).map((t) => t.text).join("");
      if (imported === `${type.p}.*` || imported.endsWith(`.${outer}`)) return {};
      after = tokens[end];
      hasImports = true;
    }
    const line = `import ${type.p}.${outer};`;
    if (!after) return { addImport: { at: 0, text: `${line}\n\n` } };
    return { addImport: { at: after.end, text: `${hasImports ? "\n" : "\n\n"}${line}` } };
  }

  private imports(statement: number): Completion {
    const first = this.tokens[statement + 1];
    const from = first && first.start < this.from ? first.start : this.from;
    const end = /^[\w$]*;/.test(this.source.slice(this.offset)) ? "" : ";";
    const items: Suggestion[] = [];
    const packages = new Set<string>();
    for (const [name, type] of [...Object.entries(this.jdk), ...this.project]) {
      if (!type.p || type.p === "java.lang") continue;
      const full = `${type.p}.${name}`;
      items.push({ label: full, detail: "", kind: kindOf(type), insert: full + end, rank: 2 });
      packages.add(type.p);
    }
    for (const name of packages) items.push({ label: `${name}.*`, detail: "whole package", kind: "keyword", insert: `${name}.*${end}`, rank: 1 });
    return { from, items };
  }
}

const kindOf = (type: TypeInfo): Suggestion["kind"] =>
  type.k === "interface" || type.k === "annotation" ? "interface" : type.k === "enum" ? "enum" : "class";

const selfType = (type: ProjectType) => (type.t.length ? `${type.name}<${type.t.join(",")}>` : type.name);

const escapeSnippet = (text: string) => text.replaceAll("$", "\\$");

/** Splits `Map<String,List<Integer>>` into its name and arguments. Wildcards become their bound. */
function parseType(type: string): { name: string; args: string[] } {
  const open = type.indexOf("<");
  if (open < 0) return { name: type.replace(/(\[\])+$/, ""), args: [] };
  const args: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open + 1; i < type.length; i++) {
    if (type[i] === "<") depth++;
    else if ((type[i] === ">" && depth-- === 0) || (type[i] === "," && depth === 0)) {
      args.push(type.slice(start, i).trim().replace(/^\? (?:extends|super) /, "").replace(/^\?$/, "Object"));
      start = i + 1;
      if (type[i] === ">") break;
    }
  }
  return { name: type.slice(0, open), args: args.filter(Boolean) };
}

const substitute = (type: string, bound: Map<string, string>) =>
  type.replace(/[A-Za-z_$][\w$]*/g, (word) => (KEYWORDS.has(word) ? word : (bound.get(word) ?? word)));
