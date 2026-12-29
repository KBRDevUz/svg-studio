/// <reference types="vite/client" />
import { createRoot } from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import App from "./App";
import { loadFonts } from "./fontLibrary";
import "./style.css";
import "./studio-ui.css";
import "./workspace-ui.css";
import "./advanced-studio.css";
void loadFonts()
  .catch(console.warn)
  .finally(() => createRoot(document.getElementById("root")!).render(<App />));
if (
  import.meta.env.PROD &&
  !isTauri() &&
  "serviceWorker" in navigator &&
  location.protocol.startsWith("http")
)
  navigator.serviceWorker.register("./sw.js").catch(console.warn);
