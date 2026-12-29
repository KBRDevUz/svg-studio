import { test, expect } from "@playwright/test";
test("GPU shader renderer draws editable SVG shapes and reports direct GPU work", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "gpu.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="50" y="50" width="200" height="150" fill="#dc2244"/><ellipse cx="300" cy="100" rx="38" ry="38" fill="#22cc66"/></svg>',
    ),
  });
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Rendering", exact: true }).click();
  await page.getByLabel("Viewport renderer").selectOption("gpu");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  const canvas = page.getByLabel("WebGL2 artwork renderer");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("data-direct", "2");
  const pixels = await canvas.evaluate((c: HTMLCanvasElement) => {
    const gl = c.getContext("webgl2")!,
      data = new Uint8Array(c.width * c.height * 4);
    gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    let red = 0,
      green = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (
        data[i] > 150 &&
        data[i + 1] < 100 &&
        data[i + 2] < 130 &&
        data[i + 3] > 200
      )
        red++;
      if (
        data[i + 1] > 150 &&
        data[i] < 90 &&
        data[i + 2] < 150 &&
        data[i + 3] > 200
      )
        green++;
    }
    return { red, green };
  });
  expect(pixels.red).toBeGreaterThan(200);
  expect(pixels.green).toBeGreaterThan(100);
});
test("raster studio paints pixels, erases, undoes and saves editable image layer", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Raster Paint Studio", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Raster Paint Studio" });
  const c = dialog.getByLabel("Editable raster canvas");
  await expect(c).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Apply layer" }),
  ).toBeEnabled();
  const r = await c.boundingBox();
  if (!r) throw Error("Paint canvas unavailable");
  await page.mouse.move(r.x + r.width * 0.35, r.y + r.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.65, r.y + r.height * 0.5, {
    steps: 10,
  });
  await page.mouse.up();
  const alpha = () =>
    c.evaluate(
      (cv: HTMLCanvasElement) =>
        cv
          .getContext("2d")!
          .getImageData(
            Math.floor(cv.width * 0.5),
            Math.floor(cv.height * 0.5),
            1,
            1,
          ).data[3],
    );
  expect(await alpha()).toBeGreaterThan(100);
  await dialog.getByRole("button", { name: "Eraser", exact: true }).click();
  await page.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.52, r.y + r.height * 0.5, {
    steps: 5,
  });
  await page.mouse.up();
  expect(await alpha()).toBeLessThan(200);
  await dialog.getByTitle("Undo raster edit").click();
  expect(await alpha()).toBeGreaterThan(100);
  await dialog.getByRole("button", { name: "Apply layer" }).click();
  await expect(page.getByText("Raster paint", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Raster Paint Studio", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Edit raster layer" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply layer" })).toBeEnabled();
  const reopened = page.getByLabel("Editable raster canvas");
  expect(
    await reopened.evaluate(
      (cv: HTMLCanvasElement) =>
        cv
          .getContext("2d")!
          .getImageData(
            Math.floor(cv.width * 0.5),
            Math.floor(cv.height * 0.5),
            1,
            1,
          ).data[3],
    ),
  ).toBeGreaterThan(100);
});

test("GPU mixes bitmap textures and clipped canvas layers without dropping artwork", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const x = c.getContext("2d")!;
    x.fillStyle = "#33dd44";
    x.fillRect(0, 0, 16, 16);
    return c.toDataURL();
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "mixed.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><defs><clipPath id="cut" clipPathUnits="userSpaceOnUse"><path d="M0 0L80 0L80 100L0 100Z" clip-rule="evenodd"/></clipPath></defs><g data-width="160" data-height="100" transform="translate(50 40)" clip-path="url(#cut)"><rect width="160" height="100" fill="#e02040"/></g><image x="240" y="60" width="90" height="90" href="' +
        png +
        '"/></svg>',
    ),
  });
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Rendering", exact: true }).click();
  await page.getByLabel("Viewport renderer").selectOption("gpu");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  const c = page.getByLabel("WebGL2 artwork renderer");
  await expect(c).toHaveAttribute("data-direct", "1");
  await expect(c).toHaveAttribute("data-raster", "1");
  const values = await c.evaluate((cv: HTMLCanvasElement) => {
    const gl = cv.getContext("webgl2")!,
      p = new Uint8Array(cv.width * cv.height * 4);
    gl.readPixels(0, 0, cv.width, cv.height, gl.RGBA, gl.UNSIGNED_BYTE, p);
    let red = 0,
      green = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i] > 160 && p[i + 1] < 90) red++;
      if (p[i + 1] > 160 && p[i] < 100) green++;
    }
    return { red, green };
  });
  expect(values.red).toBeGreaterThan(100);
  expect(values.green).toBeGreaterThan(100);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export SVG", exact: true }).click();
  const path = await (await dl).path();
  if (!path) throw Error("No SVG");
  const data = await import("node:fs/promises").then((fs) => fs.readFile(path));
  expect(data.toString()).toContain("clip-path");
  await page.locator("input[type=file]").setInputFiles({
    name: "clip.svg",
    mimeType: "image/svg+xml",
    buffer: data,
  });
  await expect(c).toHaveAttribute("data-raster", "1");
});

test("batch exports all artboards with manifest and SVG/PNG", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByTitle("Add artboard", { exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export all artboards (ZIP)", exact: true })
    .click();
  const path = await (await dl).path();
  if (!path) throw Error("No ZIP");
  const { unzipSync, strFromU8 } = await import("fflate"),
    files = unzipSync(
      await import("node:fs/promises").then((fs) => fs.readFile(path)),
    );
  expect(JSON.parse(strFromU8(files["manifest.json"])).artboards).toHaveLength(
    2,
  );
  expect(Object.keys(files).filter((k) => k.endsWith(".svg"))).toHaveLength(2);
  expect(Object.keys(files).filter((k) => k.endsWith(".png"))).toHaveLength(2);
});

test("large-document recovery falls back to IndexedDB without replacing the original snapshot", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "svg-studio.recovery.v1" && value !== "@indexeddb")
        throw new DOMException("Simulated quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "recovery.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect id="Recovery layer" x="20" y="30" width="50" height="80" fill="#ff0033"/></svg>',
    ),
  });
  await expect(page.getByText("Recovery layer", { exact: true })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("svg-studio.recovery.v1")),
    )
    .toBe("@indexeddb");
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await expect(page.getByText("Recovery layer", { exact: true })).toBeVisible();
});

test("GPU unavailable falls back to an editable Canvas2D viewport", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        if (kind === "webgl2") return null;
        return Reflect.apply(original, this, [kind, ...args]);
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Rendering", exact: true }).click();
  await page.getByLabel("Viewport renderer").selectOption("gpu");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  await expect(
    page.getByText("GPU unavailable; Canvas2D fallback", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Canvas2D artwork renderer")).toBeVisible();
});

test("multilayer physical paint survives Apply and reopen", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Raster Paint Studio", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Raster Paint Studio" });
  const canvas = dialog.getByLabel("Editable raster canvas");
  await expect(canvas).toBeVisible();
  const r = (await canvas.boundingBox())!;
  await page.mouse.click(r.x + r.width * 0.5, r.y + r.height * 0.5);
  await dialog.getByLabel("Add raster layer").click();
  await dialog.getByLabel("Raster layer name").fill("Wet overlay");
  await dialog.getByLabel("Raster layer name").press("Tab");
  await dialog
    .getByLabel("Raster tool", { exact: true })
    .selectOption("watercolor");
  await page.mouse.click(r.x + r.width * 0.55, r.y + r.height * 0.5);
  await dialog.getByLabel("Raster layer blend").selectOption("multiply");
  await expect(
    dialog.getByLabel("Select raster layer Wet overlay"),
  ).toBeVisible();
  await dialog.getByLabel("Hide Wet overlay").click();
  await expect(dialog.getByLabel("Show Wet overlay")).toBeVisible();
  await dialog.getByTitle("Undo raster edit").click();
  await expect(dialog.getByLabel("Hide Wet overlay")).toBeVisible();
  await dialog.getByRole("button", { name: "Apply layer" }).click();
  await page
    .getByRole("button", { name: "Raster Paint Studio", exact: true })
    .click();
  const reopened = page.getByRole("dialog", { name: "Edit raster layer" });
  await expect(
    reopened.getByLabel("Select raster layer Wet overlay"),
  ).toBeVisible();
  await expect(reopened.getByLabel("Raster layer blend")).toHaveValue(
    "multiply",
  );
});
