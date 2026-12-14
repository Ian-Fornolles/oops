import { editor } from "monaco-editor/editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
// Only what a Java editor needs: the full package adds every language.
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/java/register";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

editor.defineTheme("oops", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "e8a33d" },
    { token: "string", foreground: "9ccc83" },
    { token: "number", foreground: "7fc4dd" },
    { token: "comment", foreground: "7d8494", fontStyle: "italic" },
    { token: "annotation", foreground: "d7a6e8" },
  ],
  colors: {
    "editor.background": "#17191e",
    "editor.foreground": "#d9dce3",
    "editor.lineHighlightBackground": "#1f2229",
    "editorLineNumber.foreground": "#555c6b",
    "editorLineNumber.activeForeground": "#a9b0bf",
    "editorCursor.foreground": "#e8a33d",
    "editorWidget.background": "#22252d",
    "editorWidget.border": "#363b47",
  },
});

export const editorOptions: editor.IStandaloneEditorConstructionOptions = {
  theme: "oops",
  model: null,
  automaticLayout: true,
  fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace",
  fontSize: 14,
  lineHeight: 22,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  tabSize: 4,
  padding: { top: 10 },
  fixedOverflowWidgets: true,
  // Our own provider already knows the names in the file.
  wordBasedSuggestions: "off",
  // Monaco turns the last option on by itself once any other is given.
  suggest: { showStatusBar: true, snippetsPreventQuickSuggestions: false },
};
