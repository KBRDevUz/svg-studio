import { test, expect } from "@playwright/test";
const start = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Create document", exact: true })
    .click();
};
test("adaptive vector tracing previews a smooth compound path before committing", async ({
  page,
}) => {
  await start(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page
    .getByRole("button", { name: "Import & edit raster…", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Raster Import & Trace" });
  const image = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#b53d2b";
    ctx.fillRect(0, 0, 24, 24);
    ctx.clearRect(5, 5, 14, 14);
    return Array.from(
      Uint8Array.from(atob(c.toDataURL().split(",")[1]), (n) =>
        n.charCodeAt(0),
      ),
    );
  });
  await dialog
    .locator('input[type="file"]')
    .setInputFiles({
      name: "ring.png",
      mimeType: "image/png",
      buffer: Buffer.from(image),
    });
  await expect(dialog.getByLabel("Edited raster preview")).toBeVisible();
  await dialog.getByLabel("Trace method").selectOption("smooth");
  await dialog.getByRole("button", { name: "Preview vector" }).click();
  await expect(
    dialog.getByRole("status").filter({ hasText: "traced shapes" }),
  ).toContainText("1 traced shapes");
  await dialog.getByRole("button", { name: "Trace to editable SVG" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Copy SVG markup", exact: true })
    .click();
  const markup = page.getByLabel("Current SVG markup");
  await expect(markup).toHaveValue(/<path d="[^"]*C[^"]*M[^"]*C/);
  await expect(markup).toHaveValue(/fill-rule="evenodd"/);
});
test("SVG Paste retains unsaved files and supports literal source find and replacement", async ({
  page,
}) => {
  await start(page);
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page
    .getByRole("button", { name: "SVG Paste · Web Source Studio", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "SVG Paste · Web Source Studio",
  });
  const picker = modal.locator('input[type="file"]').first();
  await picker.setInputFiles({
    name: "a.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>first</p>"),
  });
  const editor = modal.getByLabel("Web source code", { exact: true });
  await expect(editor).toHaveValue("<p>first</p>");
  await editor.fill("<p>first draft first</p>");
  await picker.setInputFiles({
    name: "b.html",
    mimeType: "text/html",
    buffer: Buffer.from("<p>second</p>"),
  });
  await expect(editor).toHaveValue("<p>second</p>");
  await modal
    .getByLabel("Folder source files")
    .selectOption({ label: "a.html · unsaved draft" });
  await expect(editor).toHaveValue("<p>first draft first</p>");
  await modal.getByRole("button", { name: "Find / replace" }).click();
  await modal.getByLabel("Web source code find").fill("first");
  await modal.getByLabel("Web source code replacement").fill("changed");
  await modal.getByRole("button", { name: "Replace all" }).click();
  await expect(editor).toHaveValue("<p>changed draft changed</p>");
});
test("finite animation cycle count is project-backed and changes SVG SMIL export", async ({
  page,
}) => {
  await start(page);
  const gif = Buffer.from(
    "R0lGODlhAgABAIEAAAAAAP8AAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQJBwAAACwAAAAAAgABAAAIBQADAAgIACH5BAkNAAAALAAAAAACAAEAgQAAAAD/AAAAAAAAAAgFAAEECAgAOw==",
    "base64",
  );
  // Netscape extension's first sub-block starts with 03 01; set repeat field to 3.
  const at = gif.indexOf(Buffer.from([3, 1, 0, 0, 0]));
  expect(at).toBeGreaterThan(0);
  gif[at + 2] = 3;
  await page
    .locator('input[accept*=".svgstudio"]')
    .setInputFiles({ name: "finite.gif", mimeType: "image/gif", buffer: gif });
  const dialog = page.getByRole("dialog", { name: "Raster Import & Trace" });
  await dialog
    .getByRole("button", { name: "Animated SVG project", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  const cycles = page.getByLabel("Animation repeat count");
  await expect(cycles).toHaveValue("4");
  await cycles.fill("2");
  await cycles.press("Enter");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Copy SVG markup", exact: true })
    .click();
  await page.getByLabel("SVG source mode").selectOption("animated");
  await expect(page.getByLabel("Current SVG markup")).toHaveValue(
    /repeatCount="2"/,
  );
});
