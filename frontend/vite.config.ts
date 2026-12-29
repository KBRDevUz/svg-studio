import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const root = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
  root,
  base: "./",
  plugins: [
    react(),
    {
      name: "versioned-offline-shell",
      apply: "build",
      closeBundle() {
        const dist = resolve(root, "../dist"),
          html = readFileSync(resolve(dist, "index.html"), "utf8"),
          revision = createHash("sha256")
            .update(html)
            .digest("hex")
            .slice(0, 12);
        const sw = resolve(dist, "sw.js");
        writeFileSync(
          sw,
          readFileSync(sw, "utf8").replace(
            "svg-studio-v1",
            "svg-studio-" + revision,
          ),
        );
      },
    },
  ],
  server: { port: 1420, strictPort: true, host: "0.0.0.0" },
  build: { target: "es2023", outDir: "../dist", emptyOutDir: true },
});
