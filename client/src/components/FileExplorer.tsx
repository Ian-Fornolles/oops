import { useState, type KeyboardEvent } from "react";
import type { Problem } from "../../../shared/protocol.ts";
import { usePackages, type FileEntry } from "../collab/hooks.ts";
import type { Peer } from "../collab/presence.ts";
import { packageOfPath, type RoomSession } from "../collab/session.ts";
import { BarHearts } from "./BarHearts.tsx";
import { CloseIcon, JavaIcon, PencilIcon, PlusIcon, TrashIcon } from "./icons.tsx";

interface Props {
  session: RoomSession;
  files: FileEntry[];
  peers: Peer[];
  problems: Problem[];
  activeId: string | null;
  onOpen(id: string): void;
}

type Editing =
  | { kind: "new" | "new-package" }
  | { kind: "rename" | "delete"; id: string }
  | { kind: "new-in" | "delete-package"; name: string }
  | null;

// "Foo" clearly means Foo.java.
const asFile = (typed: string) => (!typed || typed.endsWith(".java") ? typed : `${typed}.java`);
// com/acme is how the same package looks as folders.
const asPackage = (typed: string) => typed.replaceAll("/", ".").replace(/\.$/, "");

export function FileExplorer({ session, files, peers, problems, activeId, onOpen }: Props) {
  const [editing, setEditing] = useState<Editing>(null);
  const done = () => setEditing(null);

  // Like Eclipse's package explorer: packages are flat groups, not nested folders.
  const packages = new Map<string, FileEntry[]>(usePackages(session).map((name) => [name, []]));
  for (const file of files) {
    const name = packageOfPath(file.path);
    packages.set(name, [...(packages.get(name) ?? []), file]);
  }
  const ordered = [...packages].sort(([a], [b]) => a.localeCompare(b));

  const onKey = (event: KeyboardEvent, id: string) => {
    if (event.key === "F2") setEditing({ kind: "rename", id });
    else if (event.key === "Delete") setEditing({ kind: "delete", id });
    else return;
    event.preventDefault();
  };

  const row = (file: FileEntry) => {
    const name = file.path.slice(file.path.lastIndexOf("/") + 1);
    if (editing?.kind === "rename" && editing.id === file.id) {
      return (
        <PathInput
          key={file.id}
          label={`New path for ${file.path}`}
          initial={file.path}
          complete={asFile}
          validate={(path) => session.pathError(path, file.id)}
          onSubmit={(path) => {
            session.renameFile(file.id, path);
            done();
          }}
          onCancel={done}
        />
      );
    }
    if (editing?.kind === "delete" && editing.id === file.id) {
      const remove = () => {
        session.deleteFile(file.id);
        done();
      };
      return (
        <li key={file.id} className="confirm" onKeyDown={(e) => e.key === "Escape" && done()}>
          <span>Delete {name} for everyone?</span>
          <button autoFocus className="danger" onClick={remove}>Delete</button>
          <button onClick={done}>Keep</button>
        </li>
      );
    }
    const here = peers.filter((p) => !p.isSelf && p.fileId === file.id);
    const hasError = problems.some((p) => p.path === file.path && p.severity === "error");
    const isActive = file.id === activeId;
    return (
      <li key={file.id} className={`file ${isActive ? "active" : ""} ${hasError ? "has-error" : ""}`}>
        <button className="file-open" title={file.path} aria-current={isActive} onClick={() => onOpen(file.id)} onKeyDown={(e) => onKey(e, file.id)}>
          <JavaIcon />
          <span className="file-name">{name}</span>
          {here.map((p) => (
            <span key={p.clientId} className="dot" style={{ background: p.color }} title={`${p.name} is here`} />
          ))}
        </button>
        <span className="file-actions">
          <button className="icon" title="Rename (F2)" aria-label={`Rename ${name}`} onClick={() => setEditing({ kind: "rename", id: file.id })}>
            <PencilIcon />
          </button>
          <button className="icon" title="Delete (Del)" aria-label={`Delete ${name}`} onClick={() => setEditing({ kind: "delete", id: file.id })}>
            <TrashIcon />
          </button>
        </span>
      </li>
    );
  };

  const packageHeader = (name: string, count: number) => {
    if (!name) return <h3>(default package)</h3>;
    if (editing?.kind === "delete-package" && editing.name === name) {
      const remove = () => {
        session.deletePackage(name);
        done();
      };
      return (
        <div className="confirm" onKeyDown={(e) => e.key === "Escape" && done()}>
          <span>Delete {name}{count > 0 && ` and its ${count === 1 ? "file" : `${count} files`}`} for everyone?</span>
          <button autoFocus className="danger" onClick={remove}>Delete</button>
          <button onClick={done}>Keep</button>
        </div>
      );
    }
    return (
      <div className="package">
        <h3 title={name}>{name}</h3>
        <button className="icon" title={`New class in ${name}`} aria-label={`New class in ${name}`} onClick={() => setEditing({ kind: "new-in", name })}>
          <PlusIcon />
        </button>
        <button className="icon" title={`Delete ${name}`} aria-label={`Delete package ${name}`} onClick={() => setEditing({ kind: "delete-package", name })}>
          <TrashIcon />
        </button>
      </div>
    );
  };

  return (
    <nav className="explorer" aria-label="Project files">
      <BarHearts />
      <header>
        <h2>Files</h2>
        <button className="icon" title="New file" aria-label="New file" onClick={() => setEditing({ kind: "new" })}>
          <PlusIcon />
        </button>
      </header>
      <div className="explorer-scroll">
        {editing?.kind === "new" && (
          <ul>
            <PathInput
              label="New file path"
              initial=""
              hint="Helper.java or com/acme/Helper.java"
              complete={asFile}
              validate={(path) => session.pathError(path)}
              onSubmit={(path) => {
                onOpen(session.createFile(path));
                done();
              }}
              onCancel={done}
            />
          </ul>
        )}
        {ordered.map(([name, entries]) => (
          <section key={name}>
            {packageHeader(name, entries.length)}
            <ul>
              {editing?.kind === "new-in" && editing.name === name && (
                <PathInput
                  label={`New class in ${name}`}
                  initial=""
                  hint="Helper.java"
                  complete={(typed) => typed && `${name.replaceAll(".", "/")}/${asFile(typed)}`}
                  validate={(path) => session.pathError(path)}
                  onSubmit={(path) => {
                    onOpen(session.createFile(path));
                    done();
                  }}
                  onCancel={done}
                />
              )}
              {entries.map(row)}
              {!entries.length && editing?.kind !== "new-in" && <li className="empty">Empty</li>}
            </ul>
          </section>
        ))}
        {editing?.kind === "new-package" ? (
          <ul>
            <PathInput
              label="New package name"
              initial=""
              hint="mygame or com.acme.game"
              complete={asPackage}
              validate={(name) => session.packageError(name)}
              onSubmit={(name) => {
                onOpen(session.createPackage(name));
                done();
              }}
              onCancel={done}
            />
          </ul>
        ) : (
          <button className="link new-package" title="A package of your own, with its own program to run" onClick={() => setEditing({ kind: "new-package" })}>
            <PlusIcon /> New package
          </button>
        )}
        {!files.length && editing?.kind !== "new" && (
          <p className="empty">
            No files here. If the server restarted, they return when someone who worked in this room opens it. <button className="link" onClick={() => setEditing({ kind: "new" })}>Create a file</button>
          </p>
        )}
      </div>
    </nav>
  );
}

interface PathInputProps {
  label: string;
  initial: string;
  hint?: string;
  /** Turns what was typed into the full path or name. */
  complete(typed: string): string;
  validate(path: string): string | null;
  onSubmit(path: string): void;
  onCancel(): void;
}

function PathInput({ label, initial, hint, complete, validate, onSubmit, onCancel }: PathInputProps) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const path = complete(value.trim());
    if (initial && path === initial) return onCancel();
    const problem = validate(path);
    if (problem) setError(problem);
    else onSubmit(path);
  };

  return (
    <li className="path-input">
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input
          autoFocus
          aria-label={label}
          aria-invalid={error !== null}
          spellCheck={false}
          placeholder={hint}
          value={value}
          // Select just the class name, the part people usually change.
          onFocus={(e) => e.target.setSelectionRange(value.lastIndexOf("/") + 1, Math.max(0, value.lastIndexOf(".")))}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
        />
        <button type="button" className="icon" aria-label="Cancel" onClick={onCancel}><CloseIcon /></button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </li>
  );
}
