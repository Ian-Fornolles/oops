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
    "editorLineNumber.foreground": "#918c86",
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
    "editorLineNumber.foreground": "#506384",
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
    { token: "keyword", foreground: "c2185b" },
    { token: "string", foreground: "2f6b3f" },
    { token: "number", foreground: "8a4b00" },
    { token: "comment", foreground: "8f5573" },
    { token: "annotation", foreground: "6246b8" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#fff2f6",
    "editorStickyScrollGutter.background": "#fff2f6",
    "editor.foreground": "#5c1a38",
    "editor.lineHighlightBackground": "#c2185b12",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#ffb3cb",
    "editorLineNumber.foreground": "#99597a",
    "editorLineNumber.activeForeground": "#5c1a38",
    "editorCursor.foreground": "#5c1a38",
    "editorWidget.background": "#fff2f6",
    "editorWidget.border": "#e79ab8",
    "editorSuggestWidget.foreground": "#5c1a38",
    "editorSuggestWidget.selectedBackground": "#f9c3d6",
    "editorSuggestWidget.selectedForeground": "#5c1a38",
    "editorSuggestWidget.highlightForeground": "#b8124f",
    "editorSuggestWidget.focusHighlightForeground": "#b8124f",
    "editorBracketHighlight.foreground1": "#5c1a38",
    "editorBracketHighlight.foreground2": "#b8124f",
    "editorBracketHighlight.foreground3": "#6246b8",
  },
});

editor.defineTheme("country", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "f0a868" },
    { token: "string", foreground: "b9d08f" },
    { token: "number", foreground: "f4c76b" },
    { token: "comment", foreground: "b7a68d" },
    { token: "annotation", foreground: "e3a0b0" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#252d30",
    "editorStickyScrollGutter.background": "#252d30",
    "editor.foreground": "#f7e6ca",
    "editor.lineHighlightBackground": "#ffffff0d",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#a8794d88",
    "editorLineNumber.foreground": "#b8a286",
    "editorLineNumber.activeForeground": "#f7e6ca",
    "editorCursor.foreground": "#f7e6ca",
    "editorWidget.background": "#252d30",
    "editorWidget.border": "#9a7a5f",
    "editorSuggestWidget.selectedBackground": "#5c5540",
    "editorSuggestWidget.highlightForeground": "#f0a868",
    "editorSuggestWidget.focusHighlightForeground": "#ffc48c",
    "editorBracketHighlight.foreground1": "#f7e6ca",
    "editorBracketHighlight.foreground2": "#f0a868",
    "editorBracketHighlight.foreground3": "#e3a0b0",
  },
});

editor.defineTheme("vaporwave", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "ff8fdc" },
    { token: "string", foreground: "8ff0e0" },
    { token: "number", foreground: "ffc08a" },
    { token: "comment", foreground: "a99bd6" },
    { token: "annotation", foreground: "b9a6ff" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#21104a",
    "editorStickyScrollGutter.background": "#21104a",
    "editor.foreground": "#f4e9ff",
    "editor.lineHighlightBackground": "#ffffff0d",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#8a4fd888",
    "editorLineNumber.foreground": "#9d8cd0",
    "editorLineNumber.activeForeground": "#f4e9ff",
    "editorCursor.foreground": "#f4e9ff",
    "editorWidget.background": "#21104a",
    "editorWidget.border": "#8f62d6",
    "editorSuggestWidget.selectedBackground": "#4b2a8c",
    "editorSuggestWidget.highlightForeground": "#ff8fdc",
    "editorSuggestWidget.focusHighlightForeground": "#ffb5e8",
    "editorBracketHighlight.foreground1": "#f4e9ff",
    "editorBracketHighlight.foreground2": "#ff8fdc",
    "editorBracketHighlight.foreground3": "#b9a6ff",
  },
});

editor.defineTheme("matrix", {
  base: "vs-dark",
  inherit: true,
  // One colour of light, so code is told apart by how bright it glows.
  rules: [
    { token: "keyword", foreground: "e2ffe9", fontStyle: "bold" },
    { token: "string", foreground: "b6f25c" },
    { token: "number", foreground: "5cf2c8" },
    { token: "comment", foreground: "4fa869" },
    { token: "annotation", foreground: "d9f27a" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#04140a",
    "editorStickyScrollGutter.background": "#04140a",
    "editor.foreground": "#4dff88",
    "editor.lineHighlightBackground": "#3dff7c14",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#1f9c4b88",
    "editorLineNumber.foreground": "#3f9a5b",
    "editorLineNumber.activeForeground": "#c9ffd8",
    "editorCursor.foreground": "#7dffa5",
    "editorCursor.background": "#021006",
    "editorWidget.background": "#04140a",
    "editorWidget.border": "#1f8a45",
    "editorSuggestWidget.foreground": "#8fffb2",
    "editorSuggestWidget.selectedBackground": "#0f5a2b",
    "editorSuggestWidget.selectedForeground": "#e2ffe9",
    "editorSuggestWidget.highlightForeground": "#e2ffe9",
    "editorSuggestWidget.focusHighlightForeground": "#ffffff",
    "editorBracketHighlight.foreground1": "#4dff88",
    "editorBracketHighlight.foreground2": "#c9ffd8",
    "editorBracketHighlight.foreground3": "#5cf2c8",
  },
});

const FALLBACKS = "'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace";

/** Matrix writes code in the font of its rain, with a terminal's block for a cursor. */
const themeOptions = (): editor.IEditorOptions =>
  currentTheme().id === "matrix"
    ? { fontFamily: `'M PLUS 1 Code', ${FALLBACKS}`, cursorStyle: "block", cursorBlinking: "solid" }
    : { fontFamily: `'Departure Mono', ${FALLBACKS}`, cursorStyle: "line", cursorBlinking: "blink" };

// Monaco measures letters once; cursors would sit wrong if it did so before the font arrived.
const measure = () => void document.fonts.load(`14px ${themeOptions().fontFamily}`).then(() => editor.remeasureFonts(), () => {});

// For editors already open; CodeEditor opens new ones in the right theme.
onThemeChange(() => {
  editor.setTheme(currentTheme().id);
  for (const instance of editor.getEditors()) instance.updateOptions(themeOptions());
  measure();
});
measure();

/** On a phone, long lines wrap and the margin is slim, so the code gets the width. */
export function fitEditors(isPhone: boolean) {
  for (const instance of editor.getEditors())
    instance.updateOptions({
      ...themeOptions(),
      ...(isPhone
        ? { fontSize: 13, lineHeight: 21, lineNumbersMinChars: 3, lineDecorationsWidth: 8, folding: false, glyphMargin: false, wordWrap: "on", wrappingIndent: "indent" }
        : { fontSize: 14, lineHeight: 22, lineNumbersMinChars: 5, lineDecorationsWidth: 10, folding: true, glyphMargin: true, wordWrap: "off" }),
    });
}

export const editorOptions: editor.IStandaloneEditorConstructionOptions = {
  model: null,
  automaticLayout: true,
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
