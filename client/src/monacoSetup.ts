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
    { token: "keyword", foreground: "d99a96" },
    { token: "string", foreground: "cdb98a" },
    { token: "number", foreground: "a8c0c4" },
    { token: "comment", foreground: "918c84" },
    { token: "annotation", foreground: "bfaeca" },
  ],
  colors: {
    // See-through, so the artwork shows behind the code; .editor-host darkens it.
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#141414",
    "editorStickyScrollGutter.background": "#141414",
    "editor.foreground": "#e6e2d8",
    "editor.lineHighlightBackground": "#ffffff0d",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#8f857488",
    "editorLineNumber.foreground": "#85807a",
    "editorLineNumber.activeForeground": "#e6e2d8",
    "editorCursor.foreground": "#d8d2c4",
    "editorWidget.background": "#141414",
    "editorWidget.border": "#4a4744",
    "editorSuggestWidget.selectedBackground": "#393633",
    "editorSuggestWidget.highlightForeground": "#d99a96",
    "editorSuggestWidget.focusHighlightForeground": "#f0b9b5",
    "editorBracketHighlight.foreground1": "#d8d2c4",
    "editorBracketHighlight.foreground2": "#d99a96",
    "editorBracketHighlight.foreground3": "#bfaeca",
  },
});

// Monaco measures letters once; cursors would sit wrong if it did so before the font arrived.
void document.fonts.load("14px 'Departure Mono'").then(() => editor.remeasureFonts(), () => {});

export const editorOptions: editor.IStandaloneEditorConstructionOptions = {
  theme: "oops",
  model: null,
  automaticLayout: true,
  fontFamily: "'Departure Mono', 'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace",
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
