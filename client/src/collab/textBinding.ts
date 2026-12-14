import { editor, Range } from "monaco-editor/editor";
import * as Y from "yjs";

/**
 * Two-way link between a Monaco model and a Y.Text.
 *
 * The model must use LF line endings: Yjs indexes and Monaco offsets are then
 * the same number (both count UTF-16 units). Doubles as the transaction origin
 * that marks edits as this user's, which is what scopes undo to their own work.
 */
export class TextBinding {
  readonly model: editor.ITextModel;
  readonly text: Y.Text;
  readonly undo: Y.UndoManager;
  private applyingRemote = false;
  private readonly subscription;

  constructor(text: Y.Text, model: editor.ITextModel) {
    this.text = text;
    this.model = model;
    this.undo = new Y.UndoManager(text, { trackedOrigins: new Set([this]) });
    this.subscription = model.onDidChangeContent((event) => {
      if (this.applyingRemote) return;
      text.doc!.transact(() => {
        // Offsets all refer to the text before the event, so apply from the end backwards.
        for (const change of [...event.changes].sort((a, b) => b.rangeOffset - a.rangeOffset)) {
          if (change.rangeLength) text.delete(change.rangeOffset, change.rangeLength);
          if (change.text) text.insert(change.rangeOffset, change.text);
        }
      }, this);
    });
    text.observe(this.onTextEvent);
  }

  private onTextEvent = (event: Y.YTextEvent, transaction: Y.Transaction) => {
    if (transaction.origin === this) return;
    const edits: editor.IIdentifiedSingleEditOperation[] = [];
    let offset = 0; // in the model's current text, before any of these edits
    for (const op of event.delta) {
      if (op.retain !== undefined) offset += op.retain;
      else if (typeof op.insert === "string") edits.push({ range: this.range(offset, 0), text: op.insert });
      else if (op.delete !== undefined) {
        edits.push({ range: this.range(offset, op.delete), text: "" });
        offset += op.delete;
      }
    }
    this.applyingRemote = true;
    try {
      this.model.applyEdits(edits);
    } finally {
      this.applyingRemote = false;
    }
  };

  private range(offset: number, length: number): Range {
    return Range.fromPositions(this.model.getPositionAt(offset), this.model.getPositionAt(offset + length));
  }

  dispose() {
    this.subscription.dispose();
    this.text.unobserve(this.onTextEvent);
    this.undo.destroy();
    this.model.dispose();
  }
}
