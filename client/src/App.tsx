import { lazy, Suspense, useEffect, useState } from "react";
import { setScene } from "./ambience.ts";
import { JoinForm, Landing } from "./components/Landing.tsx";

// Keeps Monaco out of the landing page's download.
const Workspace = lazy(() => import("./components/Workspace.tsx"));

const roomFromUrl = () => /^\/r\/([0-9a-f]{20}(?:[0-9a-f]{20})?)\/?$/.exec(location.pathname)?.[1] ?? null;

// A name is confirmed once per tab: reloads skip the form, opening a link does not.
const CONFIRMED = "oops.confirmed";
const NAME = "oops.name";

export function App() {
  const [roomId, setRoomId] = useState(roomFromUrl);
  const [name, setName] = useState(() => sessionStorage.getItem(CONFIRMED));
  const savedName = localStorage.getItem(NAME) ?? "";

  useEffect(() => {
    const onPop = () => setRoomId(roomFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const isInRoom = Boolean(roomId && name);
  useEffect(() => setScene(isInRoom ? "workspace" : "menu"), [isInRoom]);

  const confirm = (value: string) => {
    sessionStorage.setItem(CONFIRMED, value);
    localStorage.setItem(NAME, value);
    setName(value);
  };
  const enter = (id: string, value: string) => {
    confirm(value);
    history.pushState(null, "", `/r/${id}`);
    setRoomId(id);
  };
  const leave = () => {
    history.pushState(null, "", "/");
    setRoomId(null);
  };

  if (!roomId) return <Landing savedName={savedName} onEnter={enter} />;
  if (!name) return <JoinForm roomId={roomId} savedName={savedName} onJoin={confirm} onLeave={leave} />;
  return (
    <Suspense fallback={<p className="full-message">Opening workspace…</p>}>
      <Workspace key={roomId} roomId={roomId} name={name} onLeave={leave} />
    </Suspense>
  );
}
