import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const dist = resolve("dist");
const contentTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    // Also exercises deployment in a subdirectory.
    if (!url.pathname.startsWith("/preview/")) throw Error("Not found");
    const file = resolve(
      dist,
      decodeURIComponent(url.pathname.slice("/preview/".length)) ||
        "index.html",
    );
    if (!file.startsWith(dist + sep) || !(await stat(file)).isFile())
      throw Error("Not found");
    res.setHeader(
      "Content-Type",
      contentTypes[extname(file)] || "application/octet-stream",
    );
    res.end(await readFile(file));
  } catch {
    res.statusCode = 404;
    res.end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] }
      : {}),
  });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/preview/`);
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Rectangle (R)", exact: true })
    .waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cache = await page.evaluate(async () => {
    const names = await caches.keys();
    const name = names.find((n) => /^svg-studio-[a-f0-9]{16}$/.test(n));
    if (!name) throw Error("Versioned offline cache unavailable");
    return (await (await caches.open(name)).keys()).map((r) => r.url);
  });
  assert(
    cache.some((url) => /\/assets\/pluginWorker-.*\.js$/.test(url)),
    "Plugin worker is missing from offline application shell",
  );
  await context.setOffline(true);
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Rectangle (R)", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Icon Studio", exact: true }).click();
  const icons = page.getByRole("dialog", { name: "Icon Studio" });
  await icons.getByLabel("Search icons").fill("arrow-left");
  await icons
    .getByRole("button", { name: "Select arrow-left", exact: true })
    .waitFor();
  assert(
    cache.some((url) => /\/icon-license\.txt$/.test(url)),
    "Icon license missing from offline application",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Production web build, subdirectory deployment, versioned precache and offline reload passed.",
  );
} finally {
  if (browser) await browser.close();
  server.close();
}
