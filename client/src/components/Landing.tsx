import { useEffect, useState, type FormEvent } from "react";
import type { Account, SiteConfig } from "../../../shared/protocol.ts";
import { forgetRoom, recentRooms } from "../recentRooms.ts";
import { CloseIcon } from "./icons.tsx";
import { Logo } from "./Logo.tsx";
import { AccountLine } from "./SignIn.tsx";
import { SoundToggle } from "./SoundToggle.tsx";

const ROOM_IN_TEXT = /(?:^|\/r\/)([0-9a-f]{20}(?:[0-9a-f]{20})?)\/?$/;
const CODE = "oops.code";
const UNREACHABLE = "Could not reach the server. Check that it is running.";

async function request(path: string, init?: RequestInit) {
  const response = await fetch(path, init).catch(() => {
    throw new Error(UNREACHABLE);
  });
  if (response.status === 401) location.reload(); // signed out meanwhile; the page then asks again
  if (response.status === 404) throw new Error("That room does not exist. Check the link.");
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error ?? UNREACHABLE);
  return body as { id: string; people?: number };
}

function NameField({ value, onChange }: { value: string; onChange(value: string): void }) {
  return (
    <label className="field">
      Display name
      <input autoFocus required maxLength={40} autoComplete="nickname" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Landing({ site, savedName, onEnter, onSecret }: { site: SiteConfig; savedName: string; onEnter(roomId: string, name: string): void; onSecret(): void }) {
  const needsCode = site.needsRoomCode;
  const [name, setName] = useState(savedName);
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rooms, setRooms] = useState(recentRooms);
  const [code, setCode] = useState(() => localStorage.getItem(CODE) ?? "");

  const go = async (find: () => Promise<{ id: string }>) => {
    if (!name.trim()) return setError("Enter a display name first.");
    setBusy(true);
    setError(null);
    try {
      onEnter((await find()).id, name.trim());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  const create = async () => {
    const room = await request("/api/rooms", { method: "POST", headers: needsCode ? { "X-Room-Code": code.trim().replace(/[^\x20-\x7e]/g, "?") } : {} });
    if (needsCode) localStorage.setItem(CODE, code.trim());
    return room;
  };
  const join = (event: FormEvent) => {
    event.preventDefault();
    const id = ROOM_IN_TEXT.exec(link.trim())?.[1];
    if (!id) return setError("Paste the full room link, or the code at its end.");
    void go(() => request(`/api/rooms/${id}`));
  };

  return (
    <main className="landing">
      <SoundToggle corner />
      <div className="card">
        <h1><Logo onSecret={onSecret} /></h1>
        <p className="lead">Write, compile and run Java together in one shared workspace.</p>
        <AccountLine account={site.account} />
        <NameField value={name} onChange={setName} />
        {needsCode && (
          <label className="field">
            Access code (only for creating rooms)
            <input type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        )}
        <button className="primary" disabled={busy || (needsCode && !code.trim())} onClick={() => void go(create)}>
          Create a room
        </button>
        <form className="join" onSubmit={join}>
          <label className="field">
            Or join with a link
            <input value={link} placeholder={`${location.origin}/r/…`} onChange={(e) => setLink(e.target.value)} />
          </label>
          <button disabled={busy || !link.trim()}>Join</button>
        </form>
        {rooms.length > 0 && (
          <section className="recent" aria-labelledby="recent">
            <h2 id="recent">Your recent rooms</h2>
            <ul>
              {rooms.map((room) => (
                <li key={room.id}>
                  {/* Not checked with the server first: if the room is gone, this browser's copy can still be downloaded there. */}
                  <button disabled={busy} onClick={() => void go(async () => room)}>
                    <span>{room.files.join(", ") || "No files"}</span>
                    <small>{new Date(room.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</small>
                  </button>
                  <button className="icon" title="Remove from this list" aria-label="Remove from this list" onClick={() => setRooms(forgetRoom(room.id))}>
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </main>
  );
}

const occupancy = (people: number | null) => {
  if (people === null) return "Looking for the room…";
  if (people === 0) return "Nobody else is here right now.";
  return people === 1 ? "1 person is here." : `${people} people are here.`;
};

/** Shown when someone opens a room link. */
export function JoinForm(props: { account: Account | null; roomId: string; savedName: string; onJoin(name: string): void; onLeave(): void }) {
  const [name, setName] = useState(props.savedName);
  const [people, setPeople] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    request(`/api/rooms/${props.roomId}`).then(
      (room) => setPeople(room.people ?? 0),
      (err: Error) => setError(err.message),
    );
  }, [props.roomId]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) props.onJoin(name.trim());
  };

  return (
    <main className="landing">
      <SoundToggle corner />
      <form className="card" onSubmit={submit}>
        <h1>Join room</h1>
        <AccountLine account={props.account} />
        {error ? (
          <p className="error" role="alert">{error}</p>
        ) : (
          <>
            <p className="lead">{occupancy(people)}</p>
            <NameField value={name} onChange={setName} />
            <button className="primary" disabled={people === null}>Join</button>
          </>
        )}
        <button type="button" className="link" onClick={props.onLeave}>Go to the start page</button>
      </form>
    </main>
  );
}
