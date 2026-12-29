import { test, expect } from "@playwright/test";
const enter = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Create document", exact: true })
    .click();
};
test("batch file drag/drop places editable SVG layers and layer drag changes order", async ({
  page,
}) => {
  await enter(page);
  const drop = await page.evaluateHandle(() => {
    const dt = new DataTransfer();
    for (const [name, color] of [
      ["red", "#ff0000"],
      ["blue", "#0000ff"],
    ])
      dt.items.add(
        new File(
          [
            `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect data-name="${name}" width="20" height="20" fill="${color}"/></svg>`,
          ],
          name + ".svg",
          { type: "image/svg+xml" },
        ),
      );
    return dt;
  });
  await page
    .locator(".artboard-paper")
    .dispatchEvent("drop", { dataTransfer: drop, clientX: 500, clientY: 400 });
  await expect(page.locator(".layer-row")).toHaveCount(2);
  const first = page.locator(".layer-row").first(),
    last = page.locator(".layer-row").last();
  await first.locator(".layer-name").click();
  const name = await first.innerText();
  await first.dragTo(last, { targetPosition: { x: 20, y: 22 } });
  await expect(page.locator(".layer-row").last()).toContainText(name);
});
test("raster studio crops, removes color and imports editable vector layers", async ({
  page,
}) => {
  await enter(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page
    .getByRole("button", { name: "Import & edit raster…", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Raster Import & Trace" });
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 2;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 4, 2);
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(2, 0, 2, 2);
    return Array.from(
      Uint8Array.from(atob(c.toDataURL().split(",")[1]), (c) =>
        c.charCodeAt(0),
      ),
    );
  });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "demo.png",
    mimeType: "image/png",
    buffer: Buffer.from(data),
  });
  await expect(dialog.getByLabel("Edited raster preview")).toBeVisible();
  await dialog.getByLabel("W", { exact: true }).fill("3");
  await dialog.getByRole("button", { name: "Pick pixel" }).click();
  await dialog
    .getByLabel("Edited raster preview")
    .click({ position: { x: 1, y: 1 } });
  await dialog.getByRole("button", { name: "Trace to editable SVG" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page
      .locator(".workspace-svg path[fill], .workspace-svg g[fill] path")
      .last(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Copy SVG markup", exact: true })
    .click();
  const svg = page.getByLabel("Current SVG markup");
  await expect(svg).toHaveValue(/<path/);
  await expect(svg).not.toHaveValue(/data:image/);
});
test("GIF becomes an editable discrete SVG animation, batch timeline controls visible", async ({
  page,
}) => {
  await enter(page);
  const buffer = Buffer.from(
    "R0lGODlhAgABAIEAAAAAAP8AAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQJBwAAACwAAAAAAgABAAAIBQADAAgIACH5BAkNAAAALAAAAAACAAEAgQAAAAD/AAAAAAAAAAgFAAEECAgAOw==",
    "base64",
  );
  await page
    .locator('input[accept*=".svgstudio"]')
    .setInputFiles({ name: "motion.gif", mimeType: "image/gif", buffer });
  const dialog = page.getByRole("dialog", { name: "Raster Import & Trace" });
  await dialog
    .getByRole("button", { name: "Animated SVG project", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Filter animation tracks")).toBeVisible();
  await page.getByRole("button", { name: "Select visible keys" }).click();
  await expect(
    page.getByRole("button", { name: /Clear \([1-9]/ }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page
    .getByRole("button", { name: "Copy SVG markup", exact: true })
    .click();
  await page.getByLabel("SVG source mode").selectOption("animated");
  await expect(page.getByLabel("Current SVG markup")).toHaveValue(
    /calcMode="discrete"/,
  );
});
test("SVG Paste edits a selected inline SVG and returns source without executing JavaScript", async ({
  page,
}) => {
  await enter(page);
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page
    .getByRole("button", { name: "SVG Paste · Web Source Studio", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "SVG Paste · Web Source Studio",
  });
  await modal
    .getByLabel("Web source code")
    .fill(
      '<div id="before">before</div><svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="20" height="20" fill="#ff0000"/></svg><script>window.parent.evil=1</script>',
    );
  await expect(modal.locator("iframe")).toHaveAttribute("sandbox", "");
  await modal.getByRole("button", { name: "Edit in Studio" }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(modal).toBeHidden();
  await page.getByRole("button", { name: "Return to SVG Paste" }).click();
  await modal.getByRole("button", { name: "Apply Studio SVG to code" }).click();
  await expect(modal.getByLabel("Web source code")).toHaveValue(
    /before[\s\S]*data-name[\s\S]*window.parent.evil/,
  );
  expect(await page.evaluate(() => "evil" in window)).toBe(false);
});
