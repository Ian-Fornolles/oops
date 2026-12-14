/** Rooms opened in this browser, so a lost link does not mean lost code. */

export interface RecentRoom {
  id: string;
  /** When it was last open, in milliseconds since 1970. */
  at: number;
  /** File names, to recognise it by. */
  files: string[];
}

const KEY = "oops.rooms";
const LIMIT = 12;

export function parseRooms(json: string | null): RecentRoom[] {
  try {
    const rooms: unknown = JSON.parse(json ?? "[]");
    if (!Array.isArray(rooms)) return [];
    return rooms.filter(
      (r): r is RecentRoom => /^[0-9a-f]{20}(?:[0-9a-f]{20})?$/.test(r?.id) && typeof r.at === "number" && Array.isArray(r.files),
    );
  } catch {
    return [];
  }
}

/** The list with `room` first, without its older entry. */
export const withRoom = (rooms: RecentRoom[], room: RecentRoom) =>
  [room, ...rooms.filter((r) => r.id !== room.id)].slice(0, LIMIT);

export const recentRooms = () => parseRooms(localStorage.getItem(KEY));

export function rememberRoom(id: string, paths: string[]) {
  const files = paths.slice(0, 4).map((path) => path.slice(path.lastIndexOf("/") + 1));
  localStorage.setItem(KEY, JSON.stringify(withRoom(recentRooms(), { id, at: Date.now(), files })));
}

export function forgetRoom(id: string): RecentRoom[] {
  const rooms = recentRooms().filter((r) => r.id !== id);
  localStorage.setItem(KEY, JSON.stringify(rooms));
  return rooms;
}
