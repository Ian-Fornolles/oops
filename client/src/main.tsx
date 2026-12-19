import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/departure-mono/latin-400.css";
import "@fontsource/jacquard-24/latin-400.css";
import "@fontsource/libre-franklin/latin-800.css";
import "@fontsource/righteous/latin-400.css";
import "@fontsource/rye/latin-400.css";
import "@fontsource/sniglet/latin-800.css";
import { App } from "./App.tsx";
import { startAmbience } from "./ambience.ts";
import { startBackground } from "./background.ts";
import { Eggs } from "./components/Eggs.tsx";
import { startKeySounds } from "./sounds.ts";
import "./styles.css";

startBackground();
startKeySounds();
startAmbience();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Eggs />
  </StrictMode>,
);
