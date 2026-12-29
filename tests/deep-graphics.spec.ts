import { test, expect, chromium } from "@playwright/test";
test("alpha gradient and bitmap masks render actual pixels in SVG and Canvas2D and roundtrip with textPath", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  const result = await page.evaluate(async () => {
    const model = await import("/src/model.ts"),
      fmt = await import("/src/format.ts"),
      m = await import("/src/alphaMask.ts"),
      render = await import("/src/renderCanvas.ts"),
      textPath = await import("/src/textPath.ts");
    const d = model.newDocument(),
      board = d.boards[0];
    board.width = 200;
    board.height = 160;
    board.background = "#ffffff";
    const red = {
      ...model.shape("rect", 0, 0, 100, 60),
      stroke: "none",
      fill: model.solid("#ff0000"),
    };
    const grad = {
      ...red,
      fill: {
        kind: "linear",
        angle: 0,
        geometry: { from: [0, 0], to: [1, 0] },
        stops: [
          { offset: 0, color: "#ffffff", opacity: 0 },
          { offset: 1, color: "#ffffff", opacity: 1 },
        ],
      },
    };
    const cv = document.createElement("canvas");
    cv.width = 2;
    cv.height = 1;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#000000";
    c.fillRect(1, 0, 1, 1);
    const image = {
      ...model.shape("image", 0, 70, 100, 60),
      stroke: "none",
      imageData: cv.toDataURL(),
    };
    const txt = {
      ...model.shape("text", 100, 30, 90, 50),
      fontSize: 15,
      text: "Curve",
      fill: model.solid("#0000ff"),
    };
    const curve = {
      ...model.shape("path", 110, 15, 75, 75),
      d: "M0 35 Q38 5 75 35",
    };
    board.objects = [
      m.applyAlphaMask(red, grad),
      m.applyAlphaMask({ ...red, id: "bitmap-art", y: 70 }, image),
      textPath.attachTextPath(txt, curve),
    ];
    const svg = fmt.svgMarkup(d),
      restored = fmt.importSvg(svg).document;
    const data = await fmt.rasterizePng(d),
      url = URL.createObjectURL(data),
      im = new Image();
    im.src = url;
    await im.decode();
    const sv = document.createElement("canvas");
    sv.width = 200;
    sv.height = 160;
    sv.getContext("2d")!.drawImage(im, 0, 0);
    URL.revokeObjectURL(url);
    const cc = document.createElement("canvas"),
      view = {
        width: 200,
        height: 160,
        pan: { x: 0, y: 0 },
        zoom: 1,
        grid: false,
      },
      index = new render.SceneIndex(board.objects);
    await new Promise<void>((resolve) => {
      render.renderViewport(cc, board, index, view, resolve);
      setTimeout(resolve, 1000);
    });
    render.renderViewport(cc, board, index, view);
    const samples = (x: HTMLCanvasElement) =>
      [
        [10, 30],
        [90, 30],
        [15, 95],
        [85, 95],
      ].map(
        ([p, q]) =>
          x
            .getContext("2d")!
            .getImageData(
              Math.floor((p * x.width) / 200),
              Math.floor((q * x.height) / 160),
              1,
              1,
            ).data[1],
      );
    return {
      svg: samples(sv),
      canvas: samples(cc),
      masks: restored.boards[0].objects
        .filter((s) => s.alphaMasks?.length)
        .map((s) => s.alphaMasks![0].kind),
      path: restored.boards[0].objects.find((s) => s.textPath)?.text,
      hasGradient: svg.includes('gradientUnits="userSpaceOnUse"'),
    };
  });
  expect(result.hasGradient).toBe(true);
  expect(result.masks).toEqual(["path", "image"]);
  expect(result.path).toBe("Curve");
  for (const pixels of [result.svg, result.canvas]) {
    expect(pixels[0]).toBeGreaterThan(190);
    expect(pixels[1]).toBeLessThan(70);
    expect(pixels[2]).toBeGreaterThan(220);
    expect(pixels[3]).toBeLessThan(40);
  }
  for (let i = 0; i < 4; i++)
    expect(Math.abs(result.svg[i] - result.canvas[i])).toBeLessThan(15);
});
test("Color Studio proof previews active artwork without changing the document", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "proof.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="#22cc66"/></svg>',
    ),
  });
  await page.getByRole("button", { name: "Studio", exact: true }).click();
  await page.getByRole("button", { name: "Color Studio", exact: true }).click();
  await page.getByLabel("Proof color profile").selectOption("p3");
  await page.getByRole("button", { name: "Proof active artboard" }).click();
  await expect(
    page.getByAltText("Color-managed RGB artboard preview"),
  ).toBeVisible();
  await expect(
    page.getByText("visible pixels outside profile gamut", { exact: false }),
  ).toBeVisible();
});
test("software WebGPU renders a large scene over repeated pan frames", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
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
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:1420");
    await page
      .getByRole("button", { name: "Continue editing", exact: true })
      .click();
    const result = await page.evaluate(async () => {
      const { shape, solid } = await import("/src/model.ts"),
        { SceneIndex } = await import("/src/renderCanvas.ts"),
        { WebGpuRenderer } = await import("/src/renderWebGpu.ts");
      const objects = Array.from({ length: 1440 }, (_, i) => ({
        ...shape("rect", (i % 48) * 12, Math.floor(i / 48) * 12, 10, 10),
        fill: solid(i % 2 ? "#eb2244" : "#22aa66"),
      }));
      const board = {
        id: "stress",
        name: "Stress",
        width: 600,
        height: 400,
        objects,
      };
      const cv = document.createElement("canvas");
      document.body.append(cv);
      const errors: string[] = [];
      const renderer = await WebGpuRenderer.create(
        cv,
        () => {},
        (reason) => errors.push(reason),
      );
      const index = new SceneIndex(objects),
        t = performance.now();
      let direct = 0,
        raster = 0;
      try {
        for (let i = 0; i < 8; i++) {
          const status = renderer.render(
            board,
            index,
            {
              width: 900,
              height: 600,
              zoom: 1,
              pan: { x: i * 4, y: 0 },
              grid: false,
            },
            () => {},
          );
          direct = status.direct;
          raster = status.raster;
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
        return { direct, raster, errors, elapsed: performance.now() - t };
      } finally {
        renderer.dispose();
        cv.remove();
      }
    });
    console.log("Software WebGPU stress:", result);
    expect(result.direct).toBe(1440);
    expect(result.raster).toBe(0);
    expect(result.errors).toEqual([]);
  } finally {
    await browser.close();
  }
});
