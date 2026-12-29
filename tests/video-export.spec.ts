import { test, expect, type Page } from "@playwright/test";
import { readFile, copyFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
async function setup(page: Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "video-motion.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect id="motion" x="5" y="5" width="20" height="20" fill="#ff0000"/></svg>',
      ),
    });
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page.getByLabel("Duration seconds").fill("1");
  await page.getByLabel("Duration seconds").press("Enter");
  await page
    .getByRole("button", { name: "Add x keyframe", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Auto-key inspector changes" })
    .click();
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await page.getByLabel("X", { exact: true }).fill("95");
  await expect(page.locator(".keyframe")).toHaveCount(2);
}
test("saved work area survives recovery and exports accurately timed playable WebM", async ({
  page,
  context,
}) => {
  await setup(page);
  const ruler = page.getByRole("slider", { name: "Timeline playhead" });
  const box = await ruler.boundingBox();
  if (!box) throw Error("Missing ruler");
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
  await page.getByRole("button", { name: "Set work area start" }).click();
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.getByRole("button", { name: "Set work area end" }).click();
  await expect(page.locator(".work-area-readout")).toHaveText("0.200–0.800s");
  await expect(page.getByText("Recovery saved", { exact: true })).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await expect(page.locator(".work-area-readout")).toHaveText("0.200–0.800s");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Export WebM video", exact: true })
    .click();
  const dlg = page.getByRole("dialog", { name: "Video export" });
  await expect(dlg.getByLabel("Video range")).toHaveValue("work");
  await dlg.getByLabel("Video FPS").fill("10");
  await expect(dlg.getByRole("status")).toContainText("Encoder available");
  const pending = page.waitForEvent("download");
  await dlg.getByRole("button", { name: "Export video", exact: true }).click();
  const downloaded = await pending,
    path = (await downloaded.path())!;
  const bytes = await readFile(path);
  expect(downloaded.suggestedFilename()).toMatch(/\.webm$/);
  expect([...bytes.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
  await expect(dlg.getByText(/Exported 6 frames/)).toBeVisible();
  if (process.env.VERIFY_WEBM) await copyFile(path, process.env.VERIFY_WEBM);
  const viewer = await context.newPage();
  await viewer.goto("about:blank");
  const decoded = await viewer.evaluate(async (b64) => {
    const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
      url = URL.createObjectURL(new Blob([data], { type: "video/webm" }));
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "auto";
    document.body.append(video);
    const loaded = new Promise<void>((resolve, reject) => {
      video.addEventListener("loadeddata", () => resolve(), { once: true });
      video.addEventListener(
        "error",
        () => reject(Error(video.error?.message ?? "Cannot decode WebM")),
        { once: true },
      );
    });
    video.src = url;
    await loaded;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0);
    const first = Array.from(ctx.getImageData(30, 10, 1, 1).data),
      matte = Array.from(ctx.getImageData(115, 55, 1, 1).data);
    await new Promise<void>((resolve, reject) => {
      video.addEventListener("seeked", () => resolve(), { once: true });
      video.addEventListener("error", () => reject(Error("Seek error")), {
        once: true,
      });
      video.currentTime = 0.52;
    });
    ctx.drawImage(video, 0, 0);
    const last = Array.from(ctx.getImageData(75, 10, 1, 1).data);
    URL.revokeObjectURL(url);
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      duration: video.duration,
      first,
      last,
      matte,
    };
  }, bytes.toString("base64"));
  expect(decoded.width).toBe(120);
  expect(decoded.height).toBe(60);
  expect(decoded.duration).toBeCloseTo(0.6, 2);
  for (const p of [decoded.first, decoded.last]) {
    expect(p[0]).toBeGreaterThan(200);
    expect(p[1]).toBeLessThan(80);
  }
  expect(decoded.matte.slice(0, 3).every((v) => v > 230)).toBe(true);
  await viewer.close();
});
test("MP4 reports native encoder availability and validates settings", async ({
  page,
}) => {
  await setup(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Export MP4 video", exact: true })
    .click();
  const dlg = page.getByRole("dialog", { name: "Video export" });
  await expect(dlg.getByLabel("Video format")).toHaveValue("mp4");
  await expect(dlg.getByRole("status")).not.toContainText("Checking encoder");
  const capability = await dlg.getByRole("status").innerText();
  if (capability.includes("Encoder available")) {
    const pending = page.waitForEvent("download");
    await dlg
      .getByRole("button", { name: "Export video", exact: true })
      .click();
    const file = await pending,
      bytes = await readFile((await file.path())!);
    expect(bytes.subarray(4, 8).toString()).toBe("ftyp");
  } else {
    expect(capability).toContain("H.264 encoding is not available");
    await expect(
      dlg.getByRole("button", { name: "Export video", exact: true }),
    ).toBeDisabled();
  }
  await dlg.getByLabel("Video width").fill("121");
  await expect(
    dlg.getByRole("status").filter({ hasText: "even integers" }),
  ).toBeVisible();
  await expect(
    dlg.getByRole("button", { name: "Export video", exact: true }),
  ).toBeDisabled();
});
test("cancels video rendering without downloading a partial file", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Duration seconds").fill("5");
  await page.getByLabel("Duration seconds").press("Enter");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Export WebM video", exact: true })
    .click();
  const dlg = page.getByRole("dialog", { name: "Video export" });
  await dlg.getByLabel("Video FPS").fill("120");
  await expect(dlg.getByRole("status")).toContainText("Encoder available");
  let downloads = 0;
  page.on("download", () => downloads++);
  await dlg.getByRole("button", { name: "Export video", exact: true }).click();
  await dlg.getByRole("button", { name: "Cancel export", exact: true }).click();
  await expect(dlg.getByRole("alert")).toContainText("Export cancelled");
  expect(downloads).toBe(0);
  await expect(
    dlg.getByRole("button", { name: "Export video", exact: true }),
  ).toBeEnabled();
});

test("work-area PNG sequence carries rebased offsets and absolute source times", async ({
  page,
}) => {
  await setup(page);
  const box = await page
    .getByRole("slider", { name: "Timeline playhead" })
    .boundingBox();
  if (!box) throw Error("Missing ruler");
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
  await page.getByRole("button", { name: "Set work area start" }).click();
  await page.mouse.click(box.x + box.width * 0.8, box.y + box.height / 2);
  await page.getByRole("button", { name: "Set work area end" }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Export work area as PNG sequence",
      exact: true,
    })
    .click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/-work-frames.zip$/);
  const files = unzipSync(await readFile((await file.path())!));
  const manifest = JSON.parse(strFromU8(files["animation.json"]));
  expect(manifest.start).toBeCloseTo(0.2);
  expect(manifest.end).toBeCloseTo(0.8);
  expect(manifest.duration).toBeCloseTo(0.6);
  expect(manifest.frames).toHaveLength(18);
  expect(manifest.frames[0].time).toBeCloseTo(0.2);
  expect(manifest.frames[0].offset).toBe(0);
  expect(manifest.frames.at(-1).offset).toBeCloseTo(17 / 30);
  expect(
    manifest.frames.reduce(
      (n: number, f: { duration: number }) => n + f.duration,
      0,
    ),
  ).toBeCloseTo(0.6);
  for (const frame of manifest.frames)
    expect([...files[frame.file].slice(0, 4)]).toEqual([137, 80, 78, 71]);
});
