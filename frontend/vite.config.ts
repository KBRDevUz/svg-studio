import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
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
        const dist = resolve(root, "../dist");
        const files = (dir: string): string[] =>
          readdirSync(join(dist, dir), { withFileTypes: true }).flatMap(
            (entry) => {
              const name = [dir, entry.name].filter(Boolean).join("/");
              return entry.isDirectory() ? files(name) : [name];
            },
          );
        const paths = files("").sort();
        const hash = createHash("sha256");
        for (const path of paths)
          hash.update(path).update(readFileSync(join(dist, path)));
        const revision = hash.digest("hex").slice(0, 16);
        const sw = resolve(dist, "sw.js");
        writeFileSync(
          sw,
          readFileSync(sw, "utf8")
            .replace(
              '"svg-studio-dev"',
              JSON.stringify("svg-studio-" + revision),
            )
            .replace(
              '"__SVG_STUDIO_PRECACHE__"',
              JSON.stringify(paths.filter((p) => p !== "sw.js")),
            ),
        );
      },
    },
  ],
  server: { port: 1420, strictPort: true, host: "0.0.0.0" },
  build: { target: "es2023", outDir: "../dist", emptyOutDir: true },
});
