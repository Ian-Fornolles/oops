import { editor } from "monaco-editor/editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
// Only what a Java editor needs: the full package adds every language.
import "monaco-editor/features/register.all";
import "monaco-editor/languages/definitions/java/register";
import { currentTheme, onThemeChange, type ThemeId } from "./themes.ts";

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
  base: "vs",
  inherit: true,
  // Ink on paper.
  rules: [
    { token: "keyword", foreground: "8a2d0c", fontStyle: "bold" },
    { token: "string", foreground: "2f5a1c" },
    { token: "number", foreground: "22507a" },
    { token: "comment", foreground: "7a5a36" },
    { token: "annotation", foreground: "6a2f6e" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#f5e4bf",
    "editorStickyScrollGutter.background": "#f5e4bf",
    "editor.foreground": "#2a1508",
    "editor.lineHighlightBackground": "#8a552618",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#dcae66",
    "editorLineNumber.foreground": "#85633c",
    "editorLineNumber.activeForeground": "#2a1508",
    "editorCursor.foreground": "#2a1508",
    "editorWidget.background": "#f5e4bf",
    "editorWidget.border": "#8a5c2e",
    "editorSuggestWidget.foreground": "#2a1508",
    "editorSuggestWidget.selectedForeground": "#2a1508",
    "editorSuggestWidget.selectedBackground": "#e4c180",
    "editorSuggestWidget.highlightForeground": "#8a2d0c",
    "editorSuggestWidget.focusHighlightForeground": "#8a2d0c",
    "editorBracketHighlight.foreground1": "#2a1508",
    "editorBracketHighlight.foreground2": "#9a3b12",
    "editorBracketHighlight.foreground3": "#6a2f6e",
  },
});

editor.defineTheme("vaporwave", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "ff7fe0" },
    { token: "string", foreground: "5dffe0" },
    { token: "number", foreground: "ffd166" },
    { token: "comment", foreground: "a99bd6" },
    { token: "annotation", foreground: "b9a6ff" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#21104a",
    "editorStickyScrollGutter.background": "#21104a",
    "editor.foreground": "#fdf0ff",
    "editor.lineHighlightBackground": "#ff3ad61f",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#8a4fd888",
    "editorLineNumber.foreground": "#b07ee8",
    "editorLineNumber.activeForeground": "#f4e9ff",
    "editorCursor.foreground": "#ff8be6",
    "editorWidget.background": "#250c5c",
    "editorWidget.border": "#d34fe6",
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

editor.defineTheme("glacial", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "0b4f8a", fontStyle: "bold" },
    { token: "string", foreground: "0f6152" },
    { token: "number", foreground: "8a3d12" },
    { token: "comment", foreground: "54687a" },
    { token: "annotation", foreground: "5b3fa0" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#eef5f9",
    "editorStickyScrollGutter.background": "#eef5f9",
    "editor.foreground": "#1e2f3d",
    "editor.lineHighlightBackground": "#1f6f9417",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#a9cfe6",
    "editorLineNumber.foreground": "#566b7e",
    "editorLineNumber.activeForeground": "#1e2f3d",
    "editorCursor.foreground": "#0b4f8a",
    "editorWidget.background": "#eef5f9",
    "editorWidget.border": "#8fa8c4",
    "editorSuggestWidget.foreground": "#1e2f3d",
    "editorSuggestWidget.selectedBackground": "#c3d8ea",
    "editorSuggestWidget.selectedForeground": "#1e2f3d",
    "editorSuggestWidget.highlightForeground": "#0b4f8a",
    "editorSuggestWidget.focusHighlightForeground": "#0b4f8a",
    "editorBracketHighlight.foreground1": "#1e2f3d",
    "editorBracketHighlight.foreground2": "#1f6f94",
    "editorBracketHighlight.foreground3": "#5b3fa0",
  },
});

editor.defineTheme("gameboy", {
  base: "vs-dark",
  inherit: true,
  // The screen's darkest shade, with code told apart by how many dots are lit.
  rules: [
    { token: "keyword", foreground: "f0f8c0" },
    { token: "string", foreground: "d3e85a" },
    { token: "number", foreground: "c4f0a0" },
    { token: "comment", foreground: "98b840" },
    { token: "annotation", foreground: "f2c3d6" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#0f380f",
    "editorStickyScrollGutter.background": "#0f380f",
    "editor.foreground": "#b4d42a",
    "editor.lineHighlightBackground": "#9bbc0f21",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#30623099",
    "editorLineNumber.foreground": "#7fa02a",
    "editorLineNumber.activeForeground": "#b4d42a",
    "editorCursor.foreground": "#e0f8a0",
    "editorWidget.background": "#0f380f",
    "editorWidget.border": "#8bac0f",
    "editorSuggestWidget.foreground": "#b4d42a",
    "editorSuggestWidget.selectedBackground": "#306230",
    "editorSuggestWidget.selectedForeground": "#f0f8c0",
    "editorSuggestWidget.highlightForeground": "#f0f8c0",
    "editorSuggestWidget.focusHighlightForeground": "#ffffff",
    "editorBracketHighlight.foreground1": "#b4d42a",
    "editorBracketHighlight.foreground2": "#f0f8c0",
    "editorBracketHighlight.foreground3": "#c4f0a0",
  },
});

editor.defineTheme("steampunk", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "f0a860", fontStyle: "bold" },
    { token: "string", foreground: "b9cf8a" },
    { token: "number", foreground: "8fd0c4" },
    { token: "comment", foreground: "a98d68" },
    { token: "annotation", foreground: "e6b3c0" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#2c1d14",
    "editorStickyScrollGutter.background": "#2c1d14",
    "editor.foreground": "#f3e5ab",
    "editor.lineHighlightBackground": "#d4af371c",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#8a5a2a99",
    "editorLineNumber.foreground": "#a58653",
    "editorLineNumber.activeForeground": "#f3e5ab",
    "editorCursor.foreground": "#f2cf6a",
    "editorWidget.background": "#2c1d14",
    "editorWidget.border": "#b87333",
    "editorSuggestWidget.foreground": "#f3e5ab",
    "editorSuggestWidget.selectedBackground": "#5a3820",
    "editorSuggestWidget.selectedForeground": "#fff4cf",
    "editorSuggestWidget.highlightForeground": "#f2b25e",
    "editorSuggestWidget.focusHighlightForeground": "#ffd08a",
    "editorBracketHighlight.foreground1": "#f3e5ab",
    "editorBracketHighlight.foreground2": "#f2b25e",
    "editorBracketHighlight.foreground3": "#8fd0c4",
  },
});

editor.defineTheme("ukiyoe", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "a32a18", fontStyle: "bold" },
    { token: "string", foreground: "4a5a12" },
    { token: "number", foreground: "7a4a00" },
    { token: "comment", foreground: "6b5a44", fontStyle: "italic" },
    { token: "annotation", foreground: "6a2f6e" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#f3ebdb",
    "editorStickyScrollGutter.background": "#f3ebdb",
    "editor.foreground": "#132230",
    "editor.lineHighlightBackground": "#1b4b721c",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#8fb4c499",
    "editorLineNumber.foreground": "#75624a",
    "editorLineNumber.activeForeground": "#132230",
    "editorCursor.foreground": "#c83e2b",
    "editorWidget.background": "#f3ebdb",
    "editorWidget.border": "#132230",
    "editorSuggestWidget.foreground": "#132230",
    "editorSuggestWidget.selectedBackground": "#c5d6da",
    "editorSuggestWidget.selectedForeground": "#0b2d48",
    "editorSuggestWidget.highlightForeground": "#a32a18",
    "editorSuggestWidget.focusHighlightForeground": "#a32a18",
    "editorBracketHighlight.foreground1": "#132230",
    "editorBracketHighlight.foreground2": "#1b4b72",
    "editorBracketHighlight.foreground3": "#8a4a12",
  },
});

editor.defineTheme("blueprint", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "ffe27a", fontStyle: "bold" },
    { token: "string", foreground: "b8ffd0" },
    { token: "number", foreground: "ffc9a3" },
    { token: "comment", foreground: "9cc9f5", fontStyle: "italic" },
    { token: "annotation", foreground: "ffc4ee" },
  ],
  colors: {
    "editor.background": "#00000000",
    "editorGutter.background": "#00000000",
    "editorStickyScroll.background": "#003a8c",
    "editorStickyScrollGutter.background": "#003a8c",
    "editor.foreground": "#ffffff",
    "editor.lineHighlightBackground": "#a8e6ff24",
    "editor.lineHighlightBorder": "#00000000",
    "editor.selectionBackground": "#0d6efdb3",
    "editorLineNumber.foreground": "#9cc9f5",
    "editorLineNumber.activeForeground": "#ffffff",
    "editorCursor.foreground": "#ffe27a",
    "editorWidget.background": "#003a8c",
    "editorWidget.border": "#a8e6ff",
    "editorSuggestWidget.foreground": "#ffffff",
    "editorSuggestWidget.selectedBackground": "#0d5fdb",
    "editorSuggestWidget.selectedForeground": "#ffffff",
    "editorSuggestWidget.highlightForeground": "#ffe27a",
    "editorSuggestWidget.focusHighlightForeground": "#ffe27a",
    "editorBracketHighlight.foreground1": "#ffffff",
    "editorBracketHighlight.foreground2": "#a8e6ff",
    "editorBracketHighlight.foreground3": "#ffe27a",
  },
});

const FALLBACKS = "'Cascadia Code', Consolas, 'SF Mono', Menlo, monospace";

/** Matrix writes code in the font of its rain, with a terminal's block for a cursor. Country and Steampunk have a typewriter. */
const FONTS: Partial<Record<ThemeId, string>> = { matrix: "M PLUS 1 Code", country: "Courier Prime", glacial: "JetBrains Mono", steampunk: "Courier Prime", ukiyoe: "JetBrains Mono", blueprint: "JetBrains Mono" };
const themeOptions = (): editor.IEditorOptions => {
  const { id } = currentTheme();
  const isTerminal = id === "matrix";
  return { fontFamily: `'${FONTS[id] ?? "Departure Mono"}', ${FALLBACKS}`, cursorStyle: isTerminal ? "block" : "line", cursorBlinking: isTerminal ? "solid" : "blink" };
};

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
