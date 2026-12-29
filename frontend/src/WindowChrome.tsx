import { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Minus, Maximize2, Minimize2, X } from "lucide-react";

export function WindowChrome() {
  const desktop = isTauri();
  const [maximized, setMaximized] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!desktop) return;
    const win = getCurrentWindow();
    let active = true;
    const refresh = () =>
      void win
        .isMaximized()
        .then((v) => {
          if (active) setMaximized(v);
        })
        .catch(console.warn);
    refresh();
    const unlisten = win.onResized(refresh);
    return () => {
      active = false;
      void unlisten.then((fn) => fn()).catch(console.warn);
    };
  }, [desktop]);
  if (!desktop) return null;
  const run = (action: () => Promise<void>) =>
    void action().catch((e) => setError(String(e)));
  return (
    <div className="window-chrome">
      <div className="window-drag" data-tauri-drag-region>
        <img src="./logo.webp" alt="" draggable={false} />
        <span data-tauri-drag-region>SVG Studio</span>
        {error && <span role="status">{error}</span>}
      </div>
      <button
        aria-label="Minimize window"
        title="Minimize"
        onClick={() => run(() => getCurrentWindow().minimize())}
      >
        <Minus size={15} />
      </button>
      <button
        aria-label={maximized ? "Restore window" : "Maximize window"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={() => run(() => getCurrentWindow().toggleMaximize())}
      >
        {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
      </button>
      <button
        className="window-close"
        aria-label="Close window"
        title="Close"
        onClick={() => run(() => getCurrentWindow().close())}
      >
        <X size={16} />
      </button>
    </div>
  );
}
