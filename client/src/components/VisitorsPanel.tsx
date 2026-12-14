import { useState } from "react";
import type { BlockedAccount, Visitor } from "../../../shared/protocol.ts";
import type { RoomSession } from "../collab/session.ts";

const time = (at: number) => {
  const date = new Date(at);
  const isToday = date.toDateString() === new Date().toDateString();
  return date.toLocaleString(undefined, { ...(!isToday && { day: "numeric", month: "short" }), hour: "numeric", minute: "2-digit" });
};

/** Admins only: the server sends these lists to nobody else. */
export function VisitorsPanel({ session, visitors, blocked }: { session: RoomSession; visitors: Visitor[]; blocked: BlockedAccount[] }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const blockedEmails = new Set(blocked.map((b) => b.email));
  const ordered = [...visitors].sort((a, b) => (b.leftAt ?? Infinity) - (a.leftAt ?? Infinity) || a.enteredAt - b.enteredAt);

  const block = (email: string) => {
    session.control({ type: "block", email });
    setConfirming(null);
  };
  return (
    <div className="visitors">
      <p>Only admins see this. People are listed for 7 days after they leave.</p>
      <table>
        <thead><tr><th>Email</th><th>Display name</th><th>Last entered</th><th>Left</th><th /></tr></thead>
        <tbody>
          {ordered.map((v) =>
            confirming === v.email ? (
              <tr key={v.email} className="confirm-row" onKeyDown={(e) => e.key === "Escape" && setConfirming(null)}>
                <td colSpan={4}>Block {v.email} from every room? They are removed at once.</td>
                <td>
                  <button autoFocus className="danger" onClick={() => block(v.email)}>Block</button>
                  <button onClick={() => setConfirming(null)}>Cancel</button>
                </td>
              </tr>
            ) : (
              <tr key={v.email} className={v.leftAt === null ? "" : "left"}>
                <td className="email">{v.email}</td>
                <td>{v.name}</td>
                <td>{time(v.enteredAt)}</td>
                <td>{v.leftAt === null ? "Here now" : time(v.leftAt)}</td>
                <td>
                  {v.isAdmin ? "Admin" : blockedEmails.has(v.email) ? "Blocked" : (
                    <button aria-label={`Block ${v.email}`} onClick={() => setConfirming(v.email)}>Block</button>
                  )}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {blocked.length > 0 && (
        <section aria-labelledby="blocked">
          <h3 id="blocked">Blocked accounts</h3>
          <p>A block made here is lost if the server resets. To keep it, add the address to BLOCKED_EMAILS in the server's settings.</p>
          <ul>
            {blocked.map(({ email, isPermanent }) => (
              <li key={email}>
                <span className="email">{email}</span>
                {isPermanent ? <small>In the server's settings</small> : (
                  <button aria-label={`Unblock ${email}`} onClick={() => session.control({ type: "unblock", email })}>Unblock</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
