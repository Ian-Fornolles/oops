/** The looks a visitor can switch between by clicking the logo. Each brings its own colours, artwork and sounds. */
export const THEMES = [
  { id: "xp", name: "Windows XP", icon: ["2f6fe4", "ffffff"] },
  { id: "kitty", name: "Hello Kitty", icon: ["f06a9b", "ffffff"] },
  { id: "goth", name: "Goth", icon: ["0a0a0a", "e6e2d8"] },
  { id: "country", name: "Country", icon: ["252d30", "eda65f"] },
  { id: "vaporwave", name: "Vaporwave", icon: ["2a1260", "ff7ad9"] },
  { id: "matrix", name: "Matrix", icon: ["021006", "3dff7c"] },
  { id: "glacial", name: "Glacial", icon: ["1f6f94", "e8f1f5"] },
  { id: "gameboy", name: "GameBoy", icon: ["0f380f", "9bbc0f"] },
  { id: "steampunk", name: "Steampunk", icon: ["2c1d14", "d4af37"] },
  { id: "ukiyoe", name: "Ukiyo-e", icon: ["c83e2b", "fff3e0"] },
  { id: "blueprint", name: "Blueprint", icon: ["0047ab", "ffffff"] },
] as const;

export type Theme = (typeof THEMES)[number];
export type ThemeId = Theme["id"];

// public/theme.js reads this too.
const KEY = "oops.theme";
const listeners = new Set<() => void>();
let current: Theme = THEMES.find((theme) => theme.id === localStorage.getItem(KEY)) ?? THEMES[0];

export const currentTheme = () => current;
/** Whether this visitor has ever clicked the logo. */
export const hasChangedTheme = () => localStorage.getItem(KEY) !== null;
export const nextTheme = () => THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];

export function onThemeChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The places that can cover the site: the hidden White Noise theme, the one behind Vaporwave's statue, and GameBoy's game. */
export type Place = "white-noise" | "dream" | "blocks";
let place: Place | null = null;
/** Where the visitor is, if not on the site itself. It is never remembered. */
export const currentPlace = () => place;
export const isAway = () => place !== null;
export const isHiddenTheme = () => place === "white-noise";
export function goTo(next: Place | null) {
  place = next;
  for (const listener of listeners) listener();
}

function show() {
  document.documentElement.dataset.theme = current.id;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) icon.href = icon.href.replace(/%23\w{6}/, `%23${current.icon[0]}`).replace(/(stroke='%23)\w{6}/, `$1${current.icon[1]}`);
}

export function changeTheme(to: Theme = nextTheme()) {
  current = to;
  localStorage.setItem(KEY, current.id);
  show();
  for (const listener of listeners) listener();
}

show();
