import { languages, Range, type editor, type IDisposable } from "monaco-editor/editor";
import type { Suggestion } from "./complete.ts";

const KINDS: Record<Suggestion["kind"], languages.CompletionItemKind> = {
  method: languages.CompletionItemKind.Method,
  field: languages.CompletionItemKind.Field,
  variable: languages.CompletionItemKind.Variable,
  class: languages.CompletionItemKind.Class,
  interface: languages.CompletionItemKind.Interface,
  enum: languages.CompletionItemKind.Enum,
  keyword: languages.CompletionItemKind.Keyword,
  snippet: languages.CompletionItemKind.Snippet,
  constant: languages.CompletionItemKind.Constant,
};

// Fetched on the first suggestion, since the JDK index is large. A failed download is tried again.
let engine: ReturnType<typeof load> | null = null;
async function load() {
  const [{ complete }, jdk] = await Promise.all([import("./complete.ts"), import("./jdk.json")]);
  return { complete, jdk: jdk.default as unknown as import("./complete.ts").Jdk };
}

export interface Project {
  /** Path of the file shown by this model, or null if it is not a project file. */
  pathOf(model: editor.ITextModel): string | null;
  /** Current text of every file, by path. */
  files(): Map<string, string>;
}

export function registerCompletion(project: Project): IDisposable {
  return languages.registerCompletionItemProvider("java", {
    triggerCharacters: [".", "@"],
    async provideCompletionItems(model, position, _context, cancel) {
      engine ??= load();
      engine.catch(() => (engine = null));
      const { complete, jdk } = await engine;
      const path = project.pathOf(model);
      if (cancel.isCancellationRequested || model.isDisposed() || path === null) return null;

      // Read after the wait, so the text and the cursor belong together.
      const files = project.files().set(path, model.getValue());
      const result = complete(path, model.getOffsetAt(position), files, jdk);
      if (!result) return null;
      const range = Range.fromPositions(model.getPositionAt(result.from), position);
      return {
        suggestions: result.items.map((item): languages.CompletionItem => {
          const importAt = item.addImport && Range.fromPositions(model.getPositionAt(item.addImport.at));
          return {
            label: { label: item.label, detail: item.signature, description: item.detail },
            kind: KINDS[item.kind],
            insertText: item.insert,
            insertTextRules: item.isSnippet ? languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
            sortText: item.rank.toFixed(3).padStart(8, "0"),
            filterText: item.label,
            range,
            additionalTextEdits: importAt && [{ range: importAt, text: item.addImport!.text }],
          };
        }),
      };
    },
  });
}
