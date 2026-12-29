import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

test("custom brush picker and select retain real form state and keyboard support", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Brush (J)", exact: true }).click();
  await expect(page.locator(".brush-list button svg").first()).toBeVisible();
  const tip = page
    .locator(".studio-select select")
    .filter({ has: page.locator("option", { hasText: "diamond" }) });
  await tip.click();
  await page
    .locator(".select-popover")
    .getByRole("option", { name: "diamond", exact: true })
    .click();
  await expect(tip).toHaveValue("diamond");
  await tip.focus();
  await tip.press("Enter");
  await tip.press("ArrowDown");
  await tip.press("Enter");
  await expect(tip).toHaveValue("triangle");
  const color = page.getByLabel("Brush color", { exact: true });
  await color.click();
  await page.getByRole("button", { name: "Pick #ff526f", exact: true }).click();
  await expect(color).toHaveValue("#ff526f");
  await page.getByRole("button", { name: "Close color picker" }).click();
  await page.getByRole("button", { name: "Save custom preset" }).click();
  const dialog = page.getByRole("dialog", { name: "Custom brush name" });
  await dialog.getByRole("textbox").fill("QA brush");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Custom", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "QA brush", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 800, height: 600 });
  await color.click();
  const pop = await page.locator(".color-popover").boundingBox();
  expect(pop).not.toBeNull();
  expect(pop!.x).toBeGreaterThanOrEqual(0);
  expect(pop!.x + pop!.width).toBeLessThanOrEqual(800);
});

test("imported fonts validate, persist and embed only with explicit opt-in", async ({
  page,
}) => {
  const font = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";
  test.skip(
    !existsSync(font),
    "DejaVu test font is not installed on this runner",
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "font-demo.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><text id="demo" x="10" y="35" font-family="Arial" font-size="25">Local font</text></svg>',
      ),
    });
  await page.locator(".layer-name").filter({ hasText: "demo" }).click();
  const fontFile = page.getByLabel("Import local font file");
  await fontFile.setInputFiles({
    name: "bad.ttf",
    mimeType: "font/ttf",
    buffer: Buffer.from("not a font"),
  });
  await expect(
    page.getByRole("status").filter({ hasText: "supported font" }),
  ).toBeVisible();
  await fontFile.setInputFiles(font);
  await expect(
    page.getByRole("status").filter({ hasText: "Font saved" }),
  ).toBeVisible();
  const family = await page
    .getByLabel("Font family", { exact: true })
    .inputValue();
  expect(family).toMatch(/^StudioFont_[a-f0-9]{12}$/);
  const saveSvg = async () => {
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Export SVG", exact: true }).click();
    return readFile((await (await pending).path())!, "utf8");
  };
  expect(await saveSvg()).not.toContain("@font-face");
  // Hold the IndexedDB completion callback to reproduce the slow-storage race
  // deterministically, without sleeping or modifying the actual stored record.
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = original.call(this, value, key);
      if (this.name === "fonts" && value?.embed === true) {
        const tx = this.transaction;
        Object.defineProperty(tx, "oncomplete", {
          configurable: true,
          set(handler: IDBTransaction["oncomplete"]) {
            tx.addEventListener(
              "complete",
              (event) => {
                const release = () => handler?.call(tx, event);
                Object.defineProperty(window, "__finishFontSave", {
                  configurable: true,
                  value: release,
                });
              },
              { once: true },
            );
          },
        });
      }
      return request;
    };
  });
  const embed = page.getByLabel("Embed in SVG exports if license permits");
  await embed.check();
  await expect(embed).toBeChecked();
  await expect(embed).toBeDisabled();
  // Grant remains inactive until the storage completion is acknowledged.
  expect(await saveSvg()).not.toContain("@font-face");
  await page.waitForFunction(
    () =>
      typeof (window as Window & { __finishFontSave?: () => void })
        .__finishFontSave === "function",
  );
  await page.evaluate(() =>
    (window as Window & { __finishFontSave?: () => void }).__finishFontSave?.(),
  );
  await expect(embed).toBeEnabled();
  await expect(embed).toBeChecked();
  await expect.poll(async () => await saveSvg()).toContain("@font-face");
  await expect(page.getByText("Recovery saved", { exact: true })).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator(".layer-name").filter({ hasText: "demo" }).click();
  await expect(page.getByLabel("Font family", { exact: true })).toHaveValue(
    family,
  );
  await expect(
    page.getByLabel("Embed in SVG exports if license permits"),
  ).toBeChecked();
  expect(
    await page.evaluate(
      (f) => document.fonts.check('20px "' + f + '"'),
      family,
    ),
  ).toBe(true);
  await embed.uncheck();
  await expect(embed).not.toBeChecked();
  expect(await saveSvg()).not.toContain("@font-face");
  await expect(embed).toBeEnabled();
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator(".layer-name").filter({ hasText: "demo" }).click();
  await expect(embed).not.toBeChecked();
});
