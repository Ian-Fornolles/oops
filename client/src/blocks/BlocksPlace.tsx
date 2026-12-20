import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";
import { currentPlace, goTo, onThemeChange } from "../themes.ts";

const Blocks = lazy(() => import("./Blocks.tsx"));

/** GameBoy's game. While it is open the page waits underneath, as it does for the other places. */
export function BlocksPlace() {
  const isOpen = useSyncExternalStore(onThemeChange, currentPlace) === "blocks";
  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement;
    document.body.inert = true;
    return () => {
      document.body.inert = false;
      if (before instanceof HTMLElement) before.focus();
    };
  }, [isOpen]);
  return isOpen ? <Suspense fallback={null}><Blocks onLeave={() => goTo(null)} /></Suspense> : null;
}
