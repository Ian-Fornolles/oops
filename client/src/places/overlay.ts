import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Beside the page's body, so that the body can be switched off, or shown small inside a laptop, underneath.
 * React puts what is meant for <html> into the body, hence an element in between.
 */
const host = document.createElement("div");
host.className = "over-page";
document.documentElement.append(host);

export const overPage = (children: ReactNode) => createPortal(children, host);
