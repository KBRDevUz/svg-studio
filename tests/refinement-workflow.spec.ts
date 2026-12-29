import { test, expect, type Page } from "@playwright/test";
const start = async (page: Page) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Create document", exact: true })
    .click();
};
const openPaste = async (page: Page) => {
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page
    .getByRole("button", { name: "SVG Paste · Web Source Studio", exact: true })
    .click();
  return page.getByRole("dialog", { name: "SVG Paste · Web Source Studio" });
};
const confirm = async (page: Page) => {
  await page
    .getByRole("dialog", { name: "Confirm action" })
    .getByRole("button", { name: "Continue", exact: true })
    .click();
};
test("compound SVG hole anchors can be edited without splitting the layer", async ({
  page,
}) => {
  await start(page);
  await page.locator('input[accept*=".svgstudio"]').setInputFiles({
    name: "compound.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path id="compound" fill="#c1273d" fill-rule="evenodd" d="M0 0 L120 0 L120 120 L0 120 Z M30 30 L90 30 L90 90 L30 90 Z"/></svg>',
    ),
  });
  await page.locator(".layer-name").filter({ hasText: "compound" }).click();
  await page
    .getByRole("button", { name: "Edit nodes (A)", exact: true })
    .click();
  const picker = page.getByLabel("Editable contour");
  await expect(picker.locator("option")).toHaveCount(2);
  await picker.selectOption("1");
  await expect(page.locator(".node-handle")).toHaveCount(4);
  await page.locator('[aria-label="Contour 2 anchor 1"]').click();
  await page.getByRole("button", { name: "Insert", exact: true }).click();
  await expect(page.locator(".node-handle")).toHaveCount(5);
  await expect(
    page.locator(".layer-name").filter({ hasText: "compound" }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".node-handle")).toHaveCount(4);
});
test("explicit source recovery survives reload and deletes independently of the project", async ({
  page,
}) => {
  await start(page);
  let modal = await openPaste(page);
  const source =
    '<main><svg viewBox="0 0 20 20"><rect width="10" height="10"/></svg></main>';
  await modal.getByLabel("Web source code", { exact: true }).fill(source);
  await modal.getByRole("button", { name: "CSS", exact: true }).click();
  await modal.getByLabel("CSS code", { exact: true }).fill("main{padding:3px}");
  await modal
    .getByRole("button", { name: "Save recovery", exact: true })
    .click();
  await confirm(page);
  await expect(modal.getByRole("status")).toContainText("checkpoint saved");
  await start(page);
  modal = await openPaste(page);
  await modal
    .getByRole("button", { name: "Restore recovery", exact: true })
    .click();
  await confirm(page);
  await expect(
    modal.getByLabel("Web source code", { exact: true }),
  ).toHaveValue(source);
  await modal.getByRole("button", { name: "CSS", exact: true }).click();
  await expect(modal.getByLabel("CSS code", { exact: true })).toHaveValue(
    "main{padding:3px}",
  );
  await modal
    .getByRole("button", { name: "Delete recovery", exact: true })
    .click();
  await confirm(page);
  await expect(modal.getByRole("status")).toContainText("checkpoint deleted");
});
test("ripple time insert and work area removal preserve boundary keys", async ({
  page,
}) => {
  await start(page);
  await page.locator('input[accept*=".svgstudio"]').setInputFiles({
    name: "motion.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect id="motion" x="10" y="10" width="50" height="50"/></svg>',
    ),
  });
  await page.locator(".layer-name").filter({ hasText: "motion" }).click();
  await page
    .getByRole("button", { name: "Add x keyframe", exact: true })
    .click();
  await page.getByLabel("Insert timeline frames").fill("30");
  await page.getByRole("button", { name: "Insert time", exact: true }).click();
  await confirm(page);
  await expect(page.getByLabel("Duration seconds")).toHaveValue("6");
  const key = page.getByRole("button", {
    name: "x keyframe at 1s",
    exact: true,
  });
  await expect(key).toBeVisible();
  await key.click();
  await page
    .getByRole("button", { name: "Set work area end", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ripple delete work area", exact: true })
    .click();
  await confirm(page);
  await expect(page.getByLabel("Duration seconds")).toHaveValue("5");
  await expect(
    page.getByRole("button", { name: "x keyframe at 0s", exact: true }),
  ).toBeVisible();
});
