import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";

test("auto-key, frame-zero preview, drag, keyboard movement and duration safety", async ({
  page,
}) => {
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
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect id="motion" x="10" y="20" width="40" height="30" fill="#ff0000"/></svg>',
      ),
    });
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page
    .getByRole("button", { name: "Add x keyframe", exact: true })
    .click();
  const ruler = page.getByRole("slider", { name: "Timeline playhead" });
  await expect(ruler).toBeVisible();
  await page
    .getByRole("button", { name: "Auto-key inspector changes" })
    .click();
  await ruler.focus();
  await ruler.press("End");
  await page.getByLabel("X", { exact: true }).fill("110");
  await expect(page.locator(".keyframe")).toHaveCount(2);
  await ruler.focus();
  await ruler.press("Home");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("10");
  await page
    .getByRole("button", { name: "Next keyframe", exact: true })
    .click();
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("110");
  const end = page.getByRole("button", { name: /x keyframe at 5s/ });
  const e = await end.boundingBox(),
    r = await ruler.boundingBox();
  if (!e || !r) throw Error("Missing time ruler");
  await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.6, e.y + e.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect(
    page.getByRole("button", { name: "x keyframe at 3s", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "x keyframe at 3s", exact: true })
    .press("ArrowLeft");
  await expect(
    page.getByRole("button", { name: /x keyframe at 2\.966/ }),
  ).toBeVisible();
  await page.getByLabel("Duration seconds").fill("1");
  await page.getByLabel("Duration seconds").press("Enter");
  await expect(page.getByRole("dialog")).toContainText(
    "Shortening the animation removes",
  );
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(page.getByLabel("Duration seconds")).toHaveValue("5");
  await expect(page.locator(".keyframe")).toHaveCount(2);
});

test("geometry SVG animates in Chromium and PNG ZIP includes frame metadata", async ({
  page,
  context,
}) => {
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
        '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect id="motion" x="10" y="20" width="40" height="30" fill="#ff0000"/></svg>',
      ),
    });
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page.getByLabel("Duration seconds").fill("0.2");
  await page.getByLabel("Duration seconds").press("Enter");
  await expect(page.getByLabel("Duration seconds")).toHaveValue("0.2");
  await page
    .getByRole("button", { name: "Add w keyframe", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Auto-key inspector changes" })
    .click();
  await page.getByRole("slider", { name: "Timeline playhead" }).press("End");
  await page.getByLabel("W", { exact: true }).fill("90");
  await page.getByRole("button", { name: "Loop playback" }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const svgDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export animated SVG", exact: true })
    .click();
  const svg = await readFile((await (await svgDownload).path())!, "utf8");
  const player = await context.newPage();
  await player.goto(
    "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
  );
  await player.waitForTimeout(450);
  expect(
    await player
      .locator("[data-frame]")
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => getComputedStyle(n).display !== "none")
          .map((n) => n.getAttribute("data-frame")),
      ),
  ).toEqual(["6"]);
  await player.close();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const zipDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export PNG sequence/ }).click();
  const zip = unzipSync(
    new Uint8Array(await readFile((await (await zipDownload).path())!)),
  );
  const m = JSON.parse(new TextDecoder().decode(zip["animation.json"]));
  expect(m.frames).toHaveLength(6);
  expect(m.fps).toBe(30);
  expect(m.frames[0].time).toBe(0);
  expect(m.frames[5].time).toBeCloseTo(5 / 30);
});
