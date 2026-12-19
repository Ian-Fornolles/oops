import { editor } from "monaco-editor/editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
// Only what a Java editor needs: the full package adds every language.
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/java/register";
import { currentTheme, onThemeChange } from "./themes.ts";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };

editor.defineTheme("goth", {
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

editor.defineTheme("xp", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "0033b3" },
    { token: "string", foreground: "a31515" },
    { token: "number", foreground: "a04000" },
    { token: "comment", foreground: "1f6b1f" },
    { token: "annotation", foreground: "6f3fb0" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#f4f8ff",
    "editorStickyScrollGutter.background": "#f4f8ff",
    "editor.foreground": "#0b2350",
    "editor.lineHighlightBackground": "#0033b312",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#9cc3ff",
    "editorLineNumber.foreground": "#5d7090",
    "editorLineNumber.activeForeground": "#0b2350",
    "editorCursor.foreground": "#0b2350",
    "editorWidget.background": "#f4f8ff",
    "editorWidget.border": "#7f9db9",
    "editorSuggestWidget.foreground": "#0b2350",
    "editorSuggestWidget.selectedBackground": "#b9d5fc",
    "editorSuggestWidget.selectedForeground": "#0b2350",
    "editorSuggestWidget.highlightForeground": "#1a4fc4",
    "editorSuggestWidget.focusHighlightForeground": "#1a4fc4",
    "editorBracketHighlight.foreground1": "#0b2350",
    "editorBracketHighlight.foreground2": "#1a4fc4",
    "editorBracketHighlight.foreground3": "#6f3fb0",
  },
});

editor.defineTheme("kitty", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "bb1f74" },
    { token: "string", foreground: "1f6b4c" },
    { token: "number", foreground: "8a4b00" },
    { token: "comment", foreground: "6d6386" },
    { token: "annotation", foreground: "1a5f8f" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#fff3fa",
    "editorStickyScrollGutter.background": "#fff3fa",
    "editor.foreground": "#46206b",
    "editor.lineHighlightBackground": "#bb1f7412",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#e3bdf7",
    "editorLineNumber.foreground": "#7f5a9c",
    "editorLineNumber.activeForeground": "#46206b",
    "editorCursor.foreground": "#46206b",
    "editorWidget.background": "#fff3fa",
    "editorWidget.border": "#b98ad8",
    "editorSuggestWidget.foreground": "#46206b",
    "editorSuggestWidget.selectedBackground": "#ebd0fa",
    "editorSuggestWidget.selectedForeground": "#46206b",
    "editorSuggestWidget.highlightForeground": "#b01e6c",
    "editorSuggestWidget.focusHighlightForeground": "#b01e6c",
    "editorBracketHighlight.foreground1": "#46206b",
    "editorBracketHighlight.foreground2": "#b01e6c",
    "editorBracketHighlight.foreground3": "#1a5f8f",
  },
});

// For editors already open; CodeEditor opens new ones in the right theme.
onThemeChange(() => editor.setTheme(currentTheme().id));

// Monaco measures letters once; cursors would sit wrong if it did so before the font arrived.
void document.fonts.load("14px 'Departure Mono'").then(() => editor.remeasureFonts(), () => {});

export const editorOptions: editor.IStandaloneEditorConstructionOptions = {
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
