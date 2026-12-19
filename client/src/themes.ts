/** The looks a visitor can switch between by clicking the logo. Each brings its own colours, artwork and sounds. */
export const THEMES = [
  { id: "xp", name: "Windows XP", icon: ["2f6fe4", "ffffff"] },
  { id: "kitty", name: "Hello Kitty", icon: ["f06a9b", "ffffff"] },
  { id: "goth", name: "Goth", icon: ["0a0a0a", "e6e2d8"] },
  { id: "country", name: "Country", icon: ["252d30", "eda65f"] },
  { id: "vaporwave", name: "Vaporwave", icon: ["2a1260", "ff7ad9"] },
  { id: "matrix", name: "Matrix", icon: ["021006", "3dff7c"] },
] as const;

export type Theme = (typeof THEMES)[number];
export type ThemeId = Theme["id"];

// public/theme.js reads this too.
const KEY = "oops.theme";
const listeners = new Set<() => void>();
let current: Theme = THEMES.find((theme) => theme.id === localStorage.getItem(KEY)) ?? THEMES[0];

export const currentTheme = () => current;
export const nextTheme = () => THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];

export function onThemeChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

let hidden = false;
/** Whether the hidden White Noise theme covers the site. It is never remembered. */
export const isHiddenTheme = () => hidden;
export function setHiddenTheme(on: boolean) {
  hidden = on;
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
