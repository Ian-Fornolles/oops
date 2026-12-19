import { editor, KeyCode, KeyMod, MarkerSeverity, Range, Uri } from "monaco-editor/editor";
import * as Y from "yjs";
import type { Presence, Problem } from "../../../shared/protocol.ts";
import { registerCompletion } from "../java/provider.ts";
import { currentFiles } from "./backups.ts";
import { listPeers } from "./presence.ts";
import type { RoomSession } from "./session.ts";
import { TextBinding } from "./textBinding.ts";

interface OpenFile {
  binding: TextBinding;
  view: editor.ICodeEditorViewState | null;
}

/** Drives one Monaco editor over many shared files: tabs, undo, cursors and javac markers. */
export class EditorController {
  private readonly session: RoomSession;
  private readonly editor: editor.IStandaloneCodeEditor;
  private readonly open = new Map<string, OpenFile>();
  private readonly cursors: editor.IEditorDecorationsCollection;
  private readonly completion;
  private readonly peerStyles = document.head.appendChild(document.createElement("style"));
  private current: string | null = null;
  private problems: Problem[] = [];

  constructor(session: RoomSession, instance: editor.IStandaloneCodeEditor, onRun: () => void) {
    this.session = session;
    this.editor = instance;
    this.cursors = instance.createDecorationsCollection();
    instance.onDidChangeCursorSelection(() => this.publishSelection());
    // Monaco's own undo stack would also undo other people's edits.
    const undo = () => this.history("undo");
    const redo = () => this.history("redo");
    instance.addCommand(KeyMod.CtrlCmd | KeyCode.KeyZ, undo);
    instance.addCommand(KeyMod.CtrlCmd | KeyCode.KeyY, redo);
    instance.addCommand(KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyZ, redo);
    instance.addCommand(KeyMod.CtrlCmd | KeyCode.Enter, onRun);
    session.awareness.on("change", this.renderCursors);
    this.completion = registerCompletion({
      pathOf: (model) => {
        for (const [id, file] of this.open) if (file.binding.model === model) return session.path(id);
        return null;
      },
      files: () => new Map(currentFiles(session).map((file) => [file.path, file.content])),
    });
  }

  show(fileId: string | null) {
    const previous = this.current === null ? undefined : this.open.get(this.current);
    if (previous) previous.view = this.editor.saveViewState();
    this.current = fileId;

    const file = fileId === null ? null : this.load(fileId);
    this.editor.setModel(file?.binding.model ?? null);
    if (file?.view) this.editor.restoreViewState(file.view);
    this.session.setPresence("fileId", fileId);
    this.publishSelection();
    this.renderCursors();
    // On phones that would raise the keyboard over the code.
    if (file && !matchMedia("(pointer: coarse)").matches) this.editor.focus();
  }

  /** Drops models for files whose tab is gone. */
  retain(fileIds: string[]) {
    for (const [id, file] of this.open) {
      if (fileIds.includes(id)) continue;
      if (this.current === id) this.show(null);
      file.binding.dispose();
      this.open.delete(id);
    }
  }

  reveal(line: number, column: number) {
    this.editor.setPosition({ lineNumber: line, column });
    this.editor.revealLineInCenterIfOutsideViewport(line);
    this.editor.focus();
  }

  setProblems(problems: Problem[]) {
    this.problems = problems;
    for (const [id, file] of this.open) this.mark(id, file);
  }

  dispose() {
    this.session.awareness.off("change", this.renderCursors);
    this.completion.dispose();
    this.peerStyles.remove();
    this.editor.dispose();
    for (const { binding } of this.open.values()) binding.dispose();
    this.open.clear();
  }

  private load(fileId: string): OpenFile | null {
    const existing = this.open.get(fileId);
    if (existing) return existing;
    const text = this.session.text(fileId);
    if (!text) return null;
    const model = editor.createModel(text.toString(), "java", Uri.from({ scheme: "room", path: `/${fileId}.java` }));
    model.setEOL(editor.EndOfLineSequence.LF);
    const file: OpenFile = { binding: new TextBinding(text, model), view: null };
    this.open.set(fileId, file);
    this.mark(fileId, file);
    return file;
  }

  private history(step: "undo" | "redo") {
    if (this.current !== null) this.open.get(this.current)?.binding.undo[step]();
  }

  private mark(fileId: string, { binding: { model } }: OpenFile) {
    const path = this.session.path(fileId);
    const markers = this.problems
      .filter((p) => p.path === path && p.line <= model.getLineCount())
      .map((p) => {
        const word = model.getWordAtPosition({ lineNumber: p.line, column: p.column });
        return {
          severity: p.severity === "error" ? MarkerSeverity.Error : MarkerSeverity.Warning,
          message: p.message,
          source: "javac",
          startLineNumber: p.line,
          endLineNumber: p.line,
          startColumn: p.column,
          endColumn: word?.endColumn ?? p.column + 1,
        };
      });
    editor.setModelMarkers(model, "javac", markers);
  }

  private publishSelection() {
    const file = this.current === null ? undefined : this.open.get(this.current);
    const selection = this.editor.getSelection();
    if (!file || !selection || this.current === null) return this.session.setPresence("selection", null);
    const { model, text } = file.binding;
    const relative = (lineNumber: number, column: number) =>
      Y.relativePositionToJSON(
        Y.createRelativePositionFromTypeIndex(text, model.getOffsetAt({ lineNumber, column }), -1),
      );
    this.session.setPresence("selection", {
      fileId: this.current,
      anchor: relative(selection.selectionStartLineNumber, selection.selectionStartColumn),
      head: relative(selection.positionLineNumber, selection.positionColumn),
    });
  }

  private offsetOf(json: unknown, text: Y.Text): number | null {
    try {
      const position = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(json), this.session.doc);
      return position?.type === text ? position.index : null;
    } catch {
      return null; // presence comes from other clients and may be nonsense
    }
  }

  private renderCursors = () => {
    const file = this.current === null ? undefined : this.open.get(this.current);
    if (!file) return this.cursors.clear();
    const { model, text } = file.binding;
    const decorations: editor.IModelDeltaDecoration[] = [];
    const styles: string[] = [];

    for (const peer of listPeers(this.session.awareness)) {
      const selection: Presence["selection"] = peer.selection;
      if (peer.isSelf || selection?.fileId !== this.current) continue;
      const anchor = this.offsetOf(selection.anchor, text);
      const head = this.offsetOf(selection.head, text);
      if (anchor === null || head === null) continue;

      const at = model.getPositionAt(head);
      const cls = `peer-${peer.clientId}`;
      styles.push(`.${cls}{--peer:${peer.color}}.${cls}.peer-caret::after{content:${cssString(peer.name)}}`);
      if (anchor !== head) {
        decorations.push({
          range: Range.fromPositions(model.getPositionAt(Math.min(anchor, head)), model.getPositionAt(Math.max(anchor, head))),
          options: { className: `peer-selection ${cls}` },
        });
      }
      decorations.push({
        range: Range.fromPositions(at),
        options: {
          showIfCollapsed: true,
          beforeContentClassName: `peer-caret ${cls}${at.lineNumber === 1 ? " peer-caret-top" : ""}`,
          stickiness: editor.TrackedRangeStickiness.GrowsOnlyWhenTypingBefore,
        },
      });
    }
    const css = styles.join("");
    if (this.peerStyles.textContent !== css) this.peerStyles.textContent = css;
    this.cursors.set(decorations);
  };
}

/** Quotes any text as a CSS string. Names come from other people, so every unusual character is escaped. */
function cssString(value: string): string {
  return `"${[...value].map((c) => (/[A-Za-z0-9 ]/.test(c) ? c : `\\${c.codePointAt(0)!.toString(16)} `)).join("")}"`;
}
