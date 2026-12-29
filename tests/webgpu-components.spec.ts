import { test, expect, chromium } from "@playwright/test";
test("WebGPU renders analytic vectors and ordered raster layers using a software adapter", async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: [
      "--no-sandbox",
      "--enable-unsafe-webgpu",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--use-vulkan=swiftshader",
      "--enable-features=Vulkan",
      "--disable-gpu-sandbox",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("http://127.0.0.1:1420");
    await page
      .getByRole("button", { name: "Continue editing", exact: true })
      .click();
    const bitmap = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#2244ee";
      ctx.fillRect(0, 0, 16, 16);
      return c.toDataURL();
    });
    await page.locator("input[type=file]").setInputFiles({
      name: "webgpu.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="50" y="50" width="200" height="150" fill="#dc2244"/><ellipse cx="300" cy="100" rx="38" ry="38" fill="#22cc66"/><text x="100" y="110" font-size="26" fill="#000000">WebGPU</text><image x="30" y="220" width="50" height="50" href="' +
          bitmap +
          '"/><image x="100" y="220" width="50" height="50" href="' +
          bitmap +
          '"/></svg>',
      ),
    });
    await page
      .getByRole("button", { name: "Workspace settings", exact: true })
      .click();
    await page.getByRole("button", { name: "Rendering", exact: true }).click();
    await page.getByLabel("Viewport renderer").selectOption("webgpu");
    await page
      .getByRole("button", { name: "Close Workspace settings" })
      .click();
    const canvas = page.getByLabel("WebGPU artwork renderer");
    await expect(canvas).toHaveAttribute("data-direct", "4", {
      timeout: 25000,
    });
    await expect(canvas).toHaveAttribute("data-raster", "1");
    await expect(canvas).toHaveAttribute("data-bitmap-direct", "2", {
      timeout: 25000,
    });
    await expect(canvas).toHaveAttribute("data-texture-entries", "1");
    await expect(canvas).toHaveAttribute("data-texture-uploads", "1");
    await expect(canvas).toHaveAttribute("data-texture-bytes", "1024");
    await expect(canvas)
      .toBeVisible()
      .catch(async (e) => {
        console.error(
          "GPU diagnostics",
          errors,
          await page
            .locator(".gpu-notice")
            .getAttribute("title")
            .catch(() => null),
        );
        throw e;
      });
    const screenshot = await canvas.screenshot();
    const counts = await page.evaluate(async (data) => {
      const im = new Image();
      im.src = "data:image/png;base64," + data;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.width;
      c.height = im.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(im, 0, 0);
      const px = ctx.getImageData(0, 0, c.width, c.height).data;
      let red = 0,
        green = 0,
        blue = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > 150 && px[i + 1] < 100) red++;
        if (px[i + 1] > 150 && px[i] < 100) green++;
        if (px[i + 2] > 170 && px[i] < 100 && px[i + 1] < 120) blue++;
      }
      return { red, green, blue };
    }, screenshot.toString("base64"));
    expect(counts.red).toBeGreaterThan(200);
    expect(counts.green).toBeGreaterThan(100);
    expect(counts.blue).toBeGreaterThan(100);
    expect(errors.filter((e) => /GPU|WGSL|shader/i.test(e))).toEqual([]);
  } finally {
    await browser.close();
  }
});
test("WebGPU absence preserves Canvas2D editor", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "gpu", { value: undefined }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Rendering", exact: true }).click();
  await page.getByLabel("Viewport renderer").selectOption("webgpu");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  await expect(
    page.getByText("GPU unavailable; Canvas2D fallback", { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel("Canvas2D artwork renderer")).toBeVisible();
});
test("Live Components studio creates and inserts linked artwork", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "component.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect id="Button layer" x="20" y="20" width="100" height="60" fill="#ff0000"/></svg>',
    ),
  });
  await page.getByText("Button layer", { exact: true }).click();
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await page
    .getByRole("button", { name: "Live Components", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Live Components" });
  await modal.getByLabel("Component name").fill("Button");
  await modal.getByRole("button", { name: "Create from selection" }).click();
  await expect(
    modal.getByText("Button", { exact: true }).first(),
  ).toBeVisible();
  await modal.getByRole("button", { name: "Insert linked instance" }).click();
  await expect(
    modal.getByText("1 layers · 0 overrides", { exact: false }),
  ).toBeVisible();
  await modal.getByRole("button", { name: "Detach instance" }).click();
  await expect(
    modal.getByText("Select a linked layer", { exact: false }),
  ).toBeVisible();
});
