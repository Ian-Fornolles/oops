import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { complete, type Jdk, type Suggestion } from "../src/java/complete.ts";

const jdk = JSON.parse(readFileSync(new URL("../src/java/jdk.json", import.meta.url), "utf8")) as Jdk;

/** Completes at the | in `code`. */
function at(code: string, others: Record<string, string> = {}) {
  const offset = code.indexOf("|");
  const source = code.replace("|", "");
  const files = new Map([["Main.java", source], ...Object.entries(others)]);
  const result = complete("Main.java", offset, files, jdk);
  const items = (result?.items ?? []).toSorted((a, b) => a.rank - b.rank);
  return { items, from: result?.from, labels: items.map((i) => i.label), get: (label: string) => items.find((i) => i.label === label) as Suggestion };
}
const inMain = (body: string, imports = "import java.util.*;") => `${imports}\npublic class Main {\n public static void main(String[] args) {\n ${body}\n }\n}`;
const has = (code: string, wanted: string[], unwanted: string[] = [], others = {}) => {
  const { labels } = at(code, others);
  for (const w of wanted) assert.ok(labels.includes(w), `${code}\nexpected ${w}, got ${labels.slice(0, 15).join(" ")}`);
  for (const u of unwanted) assert.ok(!labels.includes(u), `${code}\ndid not expect ${u}`);
};

test("members of variables, literals, fields and calls", () => {
  has(inMain(`String s = "a"; s.|`), ["length", "substring", "toUpperCase"], ["valueOf", "class"]);
  has(inMain(`"abc".|`), ["charAt"]);
  has(inMain(`System.|`), ["out", "currentTimeMillis"]);
  has(inMain(`System.out.pr|`), ["println", "printf"]);
  has(inMain(`String s = ""; s.trim().|`), ["length"]);
  has(inMain(`int[] a = {1}; a.|`), ["length"], ["size"]);
  has(inMain(`String[] a = new String[2]; a[0].|`), ["length", "trim"]);
  has(inMain(`Scanner in = new Scanner(System.in); in.n|`), ["nextLine", "nextInt"]);
  has(inMain(`Math.|`), ["max", "PI", "sqrt"]);
  has(inMain(`((String) x).|`), ["length"]);
});

test("generics, var, loops and lambdas", () => {
  has(inMain(`List<String> l = new ArrayList<>(); l.get(0).|`), ["toUpperCase"]);
  has(inMain(`Map<String, List<Integer>> m = new HashMap<>(); m.get("a").|`), ["add", "stream"], ["charAt"]);
  has(inMain(`var l = new ArrayList<String>(); l.|`), ["add", "size"]);
  has(inMain(`var l = List.of("a", "b"); l.get(0).|`), ["length"]);
  has(inMain(`List<String> l = null; for (String s : l) { s.| }`), ["length"]);
  has(inMain(`List<String> l = null; for (var s : l) { s.| }`), ["length"]);
  has(inMain(`Map<String,Integer> m = null; for (var e : m.entrySet()) { e.| }`), ["getKey", "getValue"]);
  has(inMain(`Map<String,Integer> m = null; for (Map.Entry<String,Integer> e : m.entrySet()) { e.getKey().| }`), ["length"]);
  has(inMain(`List<String> l = null; l.forEach(x -> x.|)`), ["length"]);
  has(inMain(`List<String> l = null; l.stream().filter(x -> x.isEmpty()).map(y -> y.|)`), ["length"]);
  has(inMain(`List<String> l = null; l.sort((a, b) -> a.|)`), ["compareTo"]);
  has(inMain(`Object o = ""; if (o instanceof String s && s.|)`), ["length"]);
});

test("the project's own classes, across files", () => {
  const others = {
    "Dog.java": `package pets; public class Dog extends Animal { private int secret; public Dog(String n) {} public String bark(int times) { return ""; } public static Dog stray() { return null; } }`,
    "Animal.java": `package pets; public abstract class Animal { protected String name; public String getName() { return name; } }`,
    "Color.java": `enum Color { RED, GREEN(1) { void x() {} }; int code; Color next() { return RED; } }`,
    "Point.java": `record Point(int x, String label) {}`,
  };
  has(inMain(`Dog d = new Dog("x"); d.|`), ["bark", "getName"], ["secret", "stray"], others);
  has(inMain(`Dog d = null; d.getName().|`), ["length"], [], others);
  has(inMain(`Dog.|`), ["stray"], ["bark"], others);
  has(inMain(`Color.|`), ["RED", "GREEN", "valueOf", "values"], ["code"], others);
  has(inMain(`Color.RED.|`), ["next", "name", "ordinal"], [], others);
  has(inMain(`new Point(1, "a").|`), ["x", "label"], [], others);
  assert.equal(at(inMain(`new Do|`), others).get("Dog").addImport?.text, "\nimport pets.Dog;");
});

test("scope: what is declared, and what no longer is", () => {
  has(inMain(`{ int inner = 1; } int outer = 2; |`), ["outer", "args"], ["inner"]);
  has(`class A { int total; void add(int amount) { | } int twice(int n) { return n; } }`, ["total", "amount", "twice"], ["n"]);
  has(`class A { String name; void f() { this.name.| } }`, ["length"]);
  has(`class A { void f() { g().| } String g() { return ""; } }`, ["length"]);
  has(`class A { int x; String s(`.concat(`) { return ""; } void f() { | `), ["x", "s"]); // unfinished file
});

test("new, imports and snippets", () => {
  const list = at(inMain(`List<String> l = new ArrayL|`, ""));
  assert.equal(list.get("ArrayList").insert, "ArrayList<>($1)$0");
  assert.deepEqual(list.get("ArrayList").addImport, { at: 0, text: "import java.util.ArrayList;\n\n" });
  assert.equal(at(inMain(`new ArrayL|`)).get("ArrayList").addImport, undefined); // java.util.* is imported
  assert.deepEqual(at(`package a;\nclass B { Lis| }`).get("List").addImport, { at: 10, text: "\n\nimport java.util.List;" });
  has(inMain(`new Li|`), ["LinkedList"], ["List"]);
  has(inMain("so|"), ["sout"], ["psvm"]);
  has("class A { | }", ["main", "public"], ["sout"]);
  has("class A { @Over| }", ["Override"]);
  const imports = at("import java.util.Sc|\nclass A {}");
  assert.equal(imports.from, 7);
  assert.equal(imports.get("java.util.Scanner").insert, "java.util.Scanner;");
});

test("quiet where suggestions would get in the way", () => {
  for (const code of [inMain(`String s = "he|llo";`), inMain("// comm|"), inMain("/* x| */"), inMain("int coun|"), inMain("String na|"), inMain("List<String> na|"), "public class Ma|", inMain("int x = 12|")]) {
    assert.deepEqual(at(code).labels, [], code);
  }
});

test("methods keep existing parentheses, and overloads are listed separately", () => {
  assert.equal(at(inMain(`String s = ""; s.subs|(1)`)).get("substring").insert, "substring");
  assert.equal(at(inMain(`String s = ""; s.subs|`)).items.filter((i) => i.label === "substring").length, 2);
});

test("never throws or hangs on half-written code", () => {
  const source = inMain(`Map<String, List<Integer>> m = new HashMap<>(); var a = a.b(a); m.forEach((k, v) -> { for (var x : v) { x.toString(); } }); int[] z = {1,2}; z[0]++; String t = """\n text """;`);
  for (let i = 0; i <= source.length; i++) {
    for (const tail of ["", ".", "(", "<", "}", ")", "->", "]"]) {
      const text = source.slice(0, i) + tail;
      complete("Main.java", text.length, new Map([["Main.java", text]]), jdk);
    }
  }
});
