import { useSyncExternalStore } from "react";

/** Narrow screens, and phones held sideways. */
const phone = matchMedia("(max-width: 720px), (max-height: 480px) and (pointer: coarse)");
const onChange = (listener: () => void) => {
  phone.addEventListener("change", listener);
  return () => phone.removeEventListener("change", listener);
};

export const usePhone = () => useSyncExternalStore(onChange, () => phone.matches);
