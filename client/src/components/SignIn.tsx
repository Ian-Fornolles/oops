import { useEffect, useRef, useState } from "react";
import type { Account } from "../../../shared/protocol.ts";
import { Logo, useTheme } from "./Logo.tsx";
import type { ThemeId } from "../themes.ts";
import { CornerSettings } from "./SoundToggle.tsx";

/** The part of Google's sign-in script that is used here. */
interface GoogleId {
  initialize(options: { client_id: string; callback(response: { credential: string }): void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;

function loadGoogle(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => (window.google ? resolve(window.google.accounts.id) : reject(new Error("blocked")));
    script.onerror = () => reject(new Error("blocked"));
    document.head.append(script);
  }).catch((err) => {
    loading = null; // so that coming back tries again
    throw err;
  });
  return loading;
}

/** Google offers only a few looks for its button. */
const BUTTONS: Record<ThemeId, string> = { xp: "filled_blue", kitty: "outline", goth: "filled_black", country: "filled_black", vaporwave: "filled_black", matrix: "filled_black", glacial: "outline", gameboy: "filled_black", steampunk: "filled_black", ukiyoe: "outline", blueprint: "outline" };

/** Shown before everything else when the site asks visitors to sign in. */
export function SignIn({ clientId, onSignedIn }: { clientId: string; onSignedIn(account: Account): void }) {
  const button = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [google, setGoogle] = useState<GoogleId | null>(null);
  const theme = useTheme();

  useEffect(() => {
    let current = true;
    const submit = async (credential: string) => {
      setError(null);
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      }).catch(() => null);
      const body = await response?.json().catch(() => null);
      if (!current) return;
      if (response?.ok && body) onSignedIn(body as Account);
      else setError(body?.error ?? "Could not reach the server. Try again.");
    };
    loadGoogle().then(
      (google) => {
        if (!current) return;
        google.initialize({ client_id: clientId, callback: ({ credential }) => void submit(credential) });
        setGoogle(google);
      },
      () => current && setError("Google's sign-in button could not load. Turn off any ad blocker for this page, then reload."),
    );
    return () => void (current = false);
  }, [clientId, onSignedIn]);

  useEffect(() => {
    if (!google || !button.current) return;
    button.current.replaceChildren(); // Google adds a second button otherwise
    google.renderButton(button.current, { type: "standard", theme: BUTTONS[theme.id], size: "large", text: "signin_with" });
  }, [google, theme]);

  return (
    <main className="landing">
      <CornerSettings />
      <div className="card">
        <h1><Logo /></h1>
        <p className="lead">Sign in with your Google account to write Java together.</p>
        <div ref={button} className="google-button" />
        {error && <p className="error" role="alert">{error}</p>}
        <p className="privacy">
          This site's admins can see your email address and when you were in a room, for 7 days. Other people see only the display name you choose.{" "}
          <a href="/privacy.html">Privacy policy</a>
        </p>
      </div>
    </main>
  );
}

async function signOut() {
  await fetch("/api/session", { method: "DELETE" }).catch(() => null);
  sessionStorage.clear(); // the next person picks their own display name
  location.reload();
}

export function AccountLine({ account }: { account: Account | null }) {
  if (!account) return null;
  return (
    <p className="account">
      <span title={account.email}>{account.email}</span>
      {account.isAdmin && <strong>Admin</strong>}
      <button type="button" className="link" onClick={() => void signOut()}>Sign out</button>
    </p>
  );
}
