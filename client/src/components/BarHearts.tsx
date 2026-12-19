import { useTheme } from "./Logo.tsx";

/** Hello Kitty's bars are full of pale hearts that float up behind the writing. */
export function BarHearts() {
  return useTheme().id === "kitty" ? <div className="bar-hearts" aria-hidden="true" /> : null;
}
