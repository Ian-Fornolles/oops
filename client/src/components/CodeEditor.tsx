import { editor } from "monaco-editor/editor";
import { useEffect, useRef, useState } from "react";
import type { Problem } from "../../../shared/protocol.ts";
import { EditorController } from "../collab/editorController.ts";
import type { RoomSession } from "../collab/session.ts";
import { editorOptions, fitEditors } from "../monacoSetup.ts";
import { currentTheme } from "../themes.ts";
import { usePhone } from "./usePhone.ts";

export interface RevealTarget {
  fileId: string;
  line: number;
  column: number;
}

interface Props {
  session: RoomSession;
  openIds: string[];
  activeId: string | null;
  problems: Problem[];
  reveal: RevealTarget | null;
  onRun(): void;
  onCursor(line: number, column: number): void;
}

export function CodeEditor({ session, openIds, activeId, problems, reveal, onRun, onCursor }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<EditorController | null>(null);
  // Monaco keeps the callbacks it was created with; the ref gives it the latest ones.
  const callbacks = useRef({ onRun, onCursor });
  useEffect(() => void (callbacks.current = { onRun, onCursor }));

  useEffect(() => {
    const instance = editor.create(host.current!, { ...editorOptions, theme: currentTheme().id, ariaLabel: "Java source" });
    instance.onDidChangeCursorPosition((e) => callbacks.current.onCursor(e.position.lineNumber, e.position.column));
    const created = new EditorController(session, instance, () => callbacks.current.onRun());
    setController(created);
    return () => {
      setController(null);
      created.dispose();
    };
  }, [session]);

  const isPhone = usePhone();
  useEffect(() => fitEditors(isPhone), [controller, isPhone]);
  useEffect(() => controller?.show(activeId), [controller, activeId]);
  useEffect(() => controller?.retain(openIds), [controller, openIds]);
  useEffect(() => controller?.setProblems(problems), [controller, problems]);
  useEffect(() => {
    if (reveal && reveal.fileId === activeId) controller?.reveal(reveal.line, reveal.column);
  }, [controller, reveal, activeId]);

  return <div ref={host} className="editor-host" hidden={activeId === null} />;
}
