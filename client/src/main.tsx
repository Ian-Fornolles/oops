import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/courier-prime/latin-400.css";
import "@fontsource/courier-prime/latin-700.css";
import "@fontsource/departure-mono/latin-400.css";
import "@fontsource/jacquard-24/latin-400.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "@fontsource/libre-franklin/latin-800.css";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/righteous/latin-400.css";
import "@fontsource/m-plus-1-code/latin-400.css";
import "@fontsource/m-plus-1-code/latin-700.css";
import "@fontsource/rye/latin-400.css";
import "@fontsource/share-tech-mono/latin-400.css";
import "@fontsource/kaisei-tokumin/latin-500.css";
import "@fontsource/kaisei-tokumin/latin-700.css";
import "@fontsource/sniglet/latin-800.css";
import "@fontsource/special-elite/latin-400.css";
import "@fontsource/tinos/latin-400.css";
import "@fontsource/tinos/latin-700.css";
import "@fontsource/yuji-mai/latin-400.css";
import { App } from "./App.tsx";
import { startAmbience } from "./ambience.ts";
import { startBackground } from "./background.ts";
import { BlocksPlace } from "./blocks/BlocksPlace.tsx";
import { Eggs } from "./eggs/Eggs.tsx";
import { startLeaves } from "./leaves.ts";
import { startRain } from "./rain.ts";
import { startScenery } from "./scenery.ts";
import { startKeySounds } from "./sounds.ts";
import "./styles.css";
import "./eggs/eggs.css";

startBackground();
startRain();
startLeaves();
startScenery();
startKeySounds();
startAmbience();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <Eggs />
    <BlocksPlace />
  </StrictMode>,
);
