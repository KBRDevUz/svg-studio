import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function prepare(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "motion.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect id="motion" x="5" y="5" width="20" height="20" fill="#ff0000"/></svg>',
      ),
    });
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page.getByLabel("Duration seconds").fill("0.4");
  await page.getByLabel("Duration seconds").press("Enter");
  await page
    .getByRole("button", { name: "Add x keyframe", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Auto-key inspector changes" })
    .click();
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await page.getByLabel("X", { exact: true }).fill("90");
  await expect(page.locator(".keyframe")).toHaveCount(2);
}
test("editable easing curve, frame-safe reverse and measurement panel", async ({
  page,
}) => {
  await prepare(page);
  await page
    .getByRole("button", { name: "x keyframe at 0s", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit easing curve" }).click();
  const dialog = page.getByRole("dialog", { name: "Easing curve" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Curve preset").click();
  await dialog
    .getByRole("listbox")
    .getByRole("option", { name: "ease-in", exact: true })
    .click();
  await expect(dialog.getByLabel("Curve preset")).toHaveValue("ease-in");
  await dialog.getByRole("button", { name: "Back out", exact: true }).click();
  await expect(dialog.getByLabel("Curve Y1")).toHaveValue("1.56");
  await dialog.getByRole("button", { name: "Curve handle 1" }).press("ArrowUp");
  await expect(dialog.getByLabel("Curve Y1")).toHaveValue("1.57");
  await dialog.getByRole("button", { name: "Apply curve" }).click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole("button", { name: "Retime animation", exact: true })
    .click();
  const retime = page.getByRole("dialog", { name: "Retime animation" });
  await retime.getByLabel("Reverse animation (including easing)").check();
  await retime.getByRole("button", { name: "Apply timing" }).click();
  await page.getByRole("slider", { name: "Timeline playhead" }).press("Home");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("90");
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("5");
  await page.getByRole("button", { name: "Geometry measurements" }).click();
  await expect(page.getByText("Outline area", { exact: true })).toBeVisible();
  await expect(page.getByText("400 px²", { exact: true })).toBeVisible();
});
test("exports a real animated GIF with transparent moving artwork", async ({
  page,
  context,
}) => {
  await prepare(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Export animated GIF", exact: true })
    .click();
  const prompt = page.getByRole("dialog", { name: "Confirm action" });
  await expect(prompt).toContainText("256-color");
  const pending = page.waitForEvent("download");
  await prompt.getByRole("button", { name: "Continue" }).click();
  const file = await pending,
    bytes = await readFile((await file.path())!);
  expect(file.suggestedFilename()).toMatch(/\.gif$/);
  expect(bytes.subarray(0, 6).toString()).toBe("GIF89a");
  expect(bytes.includes(Buffer.from("NETSCAPE2.0"))).toBe(true);
  // Decode with Chromium's real image decoder. Animated ImageDecoder exposes each frame.
  const viewer = await context.newPage();
  await viewer.goto("about:blank");
  const result = await viewer.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const D = (globalThis as any).ImageDecoder;
    // Pixel-check the first frame with an actual HTML image regardless of WebCodecs.
    const img = new Image();
    img.src = "data:image/gif;base64," + b64;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0);
    const first = Array.from(ctx.getImageData(10, 10, 1, 1).data),
      transparent = Array.from(ctx.getImageData(115, 55, 1, 1).data);
    if (!D) return { first, transparent, frames: null, last: null };
    const decoder = new D({ data: bytes, type: "image/gif" });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack,
      decoded = await decoder.decode({ frameIndex: track.frameCount - 1 });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(decoded.image, 0, 0);
    decoded.image.close();
    decoder.close();
    return {
      first,
      transparent,
      frames: track.frameCount,
      last: Array.from(ctx.getImageData(95, 10, 1, 1).data),
    };
  }, bytes.toString("base64"));
  expect(result.first).toEqual([255, 0, 0, 255]);
  expect(result.transparent[3]).toBe(0);
  if (result.frames !== null) {
    expect(result.frames).toBe(12);
    expect(result.last).toEqual([255, 0, 0, 255]);
  }
  await viewer.close();
});

test("animated layer duplicate and internal clipboard retain translated keyframes", async ({
  page,
}) => {
  await prepare(page);
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page.keyboard.press("Control+d");
  await expect(page.locator(".keyframe")).toHaveCount(4);
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("108");
  await page.locator(".layer-name").filter({ hasText: "motion copy" }).click();
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await expect(page.locator(".keyframe")).toHaveCount(6);
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("126");
});
