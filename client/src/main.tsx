import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/departure-mono/latin-400.css";
import "@fontsource/jacquard-24/latin-400.css";
import "@fontsource/libre-franklin/latin-800.css";
import "@fontsource/righteous/latin-400.css";
import "@fontsource/m-plus-1-code/latin-400.css";
import "@fontsource/m-plus-1-code/latin-700.css";
import "@fontsource/rye/latin-400.css";
import "@fontsource/sniglet/latin-800.css";
import { App } from "./App.tsx";
import { startAmbience } from "./ambience.ts";
import { startBackground } from "./background.ts";
import { Eggs } from "./components/Eggs.tsx";
import { startRain } from "./rain.ts";
import { startKeySounds } from "./sounds.ts";
import "./styles.css";

startBackground();
startRain();
startKeySounds();
startAmbience();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Eggs />
  </StrictMode>,
);
