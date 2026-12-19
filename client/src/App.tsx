import { lazy, Suspense, useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Account, SiteConfig } from "../../shared/protocol.ts";
import { MAX_TAG } from "../../shared/whiteNoise.ts";
import { setScene } from "./ambience.ts";
import { JoinForm, Landing } from "./components/Landing.tsx";
import { SignIn } from "./components/SignIn.tsx";
import { currentPlace, goTo, onThemeChange } from "./themes.ts";

// Keeps Monaco out of the landing page's download.
const Workspace = lazy(() => import("./components/Workspace.tsx"));

const WhiteNoise = lazy(() => import("./whiteNoise/WhiteNoise.tsx"));
const Dream = lazy(() => import("./dream/Dream.tsx"));

const roomFromUrl = () => /^\/r\/([0-9a-f]{20}(?:[0-9a-f]{20})?)\/?$/.exec(location.pathname)?.[1] ?? null;

// A name is confirmed once per tab: reloads skip the form, opening a link does not.
const CONFIRMED = "oops.confirmed";
const NAME = "oops.name";

// Used when the server cannot be reached: the room then opens with this browser's copy of the
// code. It opens no doors, because the server checks every request itself.
const UNKNOWN: SiteConfig = { needsRoomCode: false, googleClientId: null, account: null };

async function loadSite(): Promise<SiteConfig> {
  const response = await fetch("/api/config");
  return response.ok ? ((await response.json()) as SiteConfig) : UNKNOWN;
}

export function App() {
  const [site, setSite] = useState<SiteConfig | null>(null);
  useEffect(() => void loadSite().catch(() => UNKNOWN).then(setSite), []);
  const signedIn = useCallback((account: Account) => setSite((site) => site && { ...site, account }), []);
  const [roomId, setRoomId] = useState(roomFromUrl);
  const [name, setName] = useState(() => sessionStorage.getItem(CONFIRMED));
  const savedName = localStorage.getItem(NAME) ?? site?.account?.name.slice(0, 40) ?? "";
  const place = useSyncExternalStore(onThemeChange, currentPlace);
  const mustSignIn = site !== null && site.googleClientId !== null && site.account === null;

  useEffect(() => {
    const onPop = () => {
      goTo(null);
      setRoomId(roomFromUrl());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const isInRoom = Boolean(site && !mustSignIn && roomId && name);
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

  // While people are in one of the 3D places, the page waits behind it.
  const isInWhiteNoise = place === "white-noise" && site !== null && !mustSignIn && !roomId;
  const isElsewhere = isInWhiteNoise || place === "dream";
  useEffect(() => {
    document.body.inert = isElsewhere;
  }, [isElsewhere]);

  if (!site) return null;
  const page = mustSignIn ? (
    <SignIn clientId={site.googleClientId!} onSignedIn={signedIn} />
  ) : !roomId ? (
    <Landing site={site} savedName={savedName} onEnter={enter} onSecret={() => goTo("white-noise")} />
  ) : !name ? (
    <JoinForm account={site.account} roomId={roomId} savedName={savedName} onJoin={confirm} onLeave={leave} />
  ) : (
    <Suspense fallback={<p className="full-message">Opening workspace…</p>}>
      <Workspace key={roomId} roomId={roomId} name={name} onLeave={leave} />
    </Suspense>
  );
  return (
    <>
      {page}
      <Suspense fallback={<div style={{ position: "fixed", inset: 0, zIndex: 20, background: place === "dream" ? "#1b0c52" : "#fff" }} />}>
        {/* Only a name they chose here: the suggested one may be their real one. */}
        {isInWhiteNoise && <WhiteNoise name={localStorage.getItem(NAME)?.trim().slice(0, MAX_TAG) ?? ""} onLeave={() => goTo(null)} />}
        {place === "dream" && <Dream onLeave={() => goTo(null)} />}
      </Suspense>
    </>
  );
}
