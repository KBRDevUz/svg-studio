import { test, expect } from "@playwright/test";
test("draw, edit, export and reopen native project", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page
    .getByRole("button", { name: "Rectangle (R)", exact: true })
    .click();
  const area = await page.locator(".workspace-svg").boundingBox();
  if (!area) throw Error("Canvas unavailable");
  await page.mouse.move(area.x + area.width * 0.35, area.y + area.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(
    area.x + area.width * 0.65,
    area.y + area.height * 0.6,
    { steps: 12 },
  );
  await page.mouse.up();
  await expect(page.locator(".layer-name")).toHaveCount(1);
  await page.getByLabel("Layer name", { exact: true }).fill("Test rectangle");
  await page.getByLabel("Fill type").selectOption("linear");
  await expect(page.locator("linearGradient")).toHaveCount(1);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toMatch(/\.svgstudio$/);
  const path = await file.path();
  if (!path) throw Error("Download unavailable");
  await page.locator("input[type=file]").setInputFiles({
    name: "test.svgstudio",
    mimeType: "application/json",
    buffer: await import("node:fs/promises").then((fs) => fs.readFile(path)),
  });
  await expect(page.getByText("Test rectangle", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const png = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  expect((await png).suggestedFilename()).toMatch(/\.png$/);
  await expect(page.locator(".layer-name")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("safe SVG import and explicit rejection of active content", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "sample.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><rect id="editable" x="10" y="20" width="100" height="80" fill="#ff0000"/></svg>',
    ),
  });
  await expect(page.getByText("editable", { exact: true })).toBeVisible();
  await input.setInputFiles({
    name: "bad.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    ),
  });
  await expect(page.getByRole("status")).toContainText("Could not open file");
  await expect(page.getByText("editable", { exact: true })).toBeVisible();
});
test("pen creates editable nodes, undo/redo and timeline retain data", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Pen (P)", exact: true }).click();
  const area = await page.locator(".workspace-svg").boundingBox();
  if (!area) throw Error("Canvas unavailable");
  await page.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.3);
  await page.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.6);
  await page.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.3);
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(".node-handle")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Add x keyframe", exact: true })
    .click();
  await expect(page.locator(".keyframe")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".keyframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.locator(".keyframe")).toHaveCount(1);
});
test("SVG export round-trips supported geometry and local gradients", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles({
    name: "sample.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><rect id="editable" x="10" y="20" width="100" height="80" fill="#ff0000"/></svg>',
    ),
  });
  await page.getByText("editable", { exact: true }).click();
  await page.getByLabel("Fill type").selectOption("linear");
  await page.getByLabel("°", { exact: true }).fill("30");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export SVG", exact: true }).click();
  const file = await result;
  const path = await file.path();
  if (!path) throw Error("Missing SVG");
  await input.setInputFiles({
    name: "export.svg",
    mimeType: "image/svg+xml",
    buffer: await import("node:fs/promises").then((fs) => fs.readFile(path)),
  });
  await expect(page.getByText("editable", { exact: true })).toBeVisible();
  await page.getByText("editable", { exact: true }).click();
  await expect(page.getByLabel("Fill type")).toHaveValue("linear");
  await expect(page.getByLabel("°", { exact: true })).toHaveValue("30");
});
test("dragging the pen creates cubic curves with editable control handles", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Pen (P)", exact: true }).click();
  const a = await page.locator(".workspace-svg").boundingBox();
  if (!a) throw Error("Canvas unavailable");
  await page.mouse.move(a.x + a.width * 0.4, a.y + a.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width * 0.46, a.y + a.height * 0.35, {
    steps: 6,
  });
  await page.mouse.up();
  await page.mouse.click(a.x + a.width * 0.65, a.y + a.height * 0.5);
  await page.keyboard.press("Enter");
  await expect(page.locator(".node-handle")).toHaveCount(4);
  await expect(page.locator(".artboard-paper+g path")).toHaveAttribute(
    "d",
    /C/,
  );
});

test("Canvas2D viewport and editable Sketch export/import", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "graphic.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect id="Roundtrip" x="50" y="50" width="150" height="100" fill="#cc2244"/></svg>',
    ),
  });
  await expect(page.getByText("Roundtrip", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Switch to Canvas2D renderer" })
    .click();
  await expect(page.locator("canvas")).toBeVisible();
  await expect
    .poll(async () =>
      page
        .locator("canvas")
        .evaluate((c: HTMLCanvasElement) => c.toDataURL().length),
    )
    .toBeGreaterThan(1000);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Export Sketch", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Sketch compatibility report" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download.*Sketch/i }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.sketch$/);
  const path = await file.path();
  if (!path) throw Error("Missing export");
  await page.locator("input[type=file]").setInputFiles({
    name: "graphic.sketch",
    mimeType: "application/zip",
    buffer: await import("node:fs/promises").then((fs) => fs.readFile(path)),
  });
  await expect(
    page.getByRole("dialog", { name: "Sketch compatibility report" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
