import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/departure-mono/latin-400.css";
import "@fontsource/jacquard-24/latin-400.css";
import { App } from "./App.tsx";
import { startBackground } from "./background.ts";
import { startKeySounds } from "./sounds.ts";
import "./styles.css";

startBackground();
startKeySounds();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
