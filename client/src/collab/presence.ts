import type { Awareness } from "y-protocols/awareness";
import type { Presence } from "../../../shared/protocol.ts";

export interface Peer {
  clientId: number;
  isSelf: boolean;
  name: string;
  color: string;
  fileId: string | null;
  selection: Presence["selection"];
}

const COLORS = ["#4fb3d9", "#e07a5f", "#8bc16a", "#c792ea", "#e6c34a", "#f28cb1", "#5fc9b0", "#f0934e"];

export const randomColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];

/**
 * A free colour to switch to if someone else has ours, else null. Only the
 * higher client id gives way, so two clients never swap back and forth.
 */
export function resolveColorClash(awareness: Awareness): string | null {
  const [self, ...others] = listPeers(awareness);
  if (!self?.isSelf || !others.some((p) => p.color === self.color && p.clientId < self.clientId)) return null;
  return COLORS.find((color) => !others.some((p) => p.color === color)) ?? null;
}

/** Everyone in the room, self first. Other clients write this state, so every field is checked. */
export function listPeers(awareness: Awareness): Peer[] {
  const peers: Peer[] = [];
  for (const [clientId, raw] of awareness.getStates()) {
    const state = raw as Partial<Presence>;
    const { name, color } = state.user ?? {};
    peers.push({
      clientId,
      isSelf: clientId === awareness.clientID,
      name: typeof name === "string" && name.trim() ? name.trim().slice(0, 40) : "Someone",
      color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : COLORS[0],
      fileId: typeof state.fileId === "string" ? state.fileId : null,
      selection: state.selection ?? null,
    });
  }
  return peers.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.clientId - b.clientId);
}
