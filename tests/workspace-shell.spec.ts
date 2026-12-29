import { test, expect } from "@playwright/test";
test("Home opens before Studio and creates an editable project", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".workspace-svg")).toHaveCount(0);
  await page.getByLabel("New document name").fill("Workspace QA");
  await page.getByLabel("New width", { exact: true }).fill("1200");
  await page.getByLabel("New height", { exact: true }).fill("800");
  await page.getByRole("button", { name: "Create document" }).click();
  await expect(page.getByLabel("Document name")).toHaveValue("Workspace QA");
  await expect(page.locator(".workspace-svg")).toBeVisible();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Workspace QA", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await expect(page.getByLabel("Document name")).toHaveValue("Workspace QA");
});
test("preferences are live, validated, persisted and restoreable", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page.getByRole("button", { name: "Deep ocean", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-id", "ocean");
  await page.getByLabel("Interface density").selectOption("compact");
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
  await page
    .getByRole("button", { name: "Editing & navigation", exact: true })
    .click();
  await page.getByLabel("Grid spacing").focus();
  await page.getByLabel("Grid spacing").press("End");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await expect(page.locator("#board-grid")).toHaveAttribute("width", "256");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Home", exact: true }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme-id", "ocean");
  await page
    .getByRole("button", { name: "Workspace settings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Workspace & panels", exact: true })
    .click();
  await page.getByLabel("Startup screen").selectOption("studio");
  await page.getByRole("button", { name: "Close Workspace settings" }).click();
  await page.reload();
  await expect(page.locator(".workspace-svg")).toBeVisible();
});
test("nonmodal AI dock, collapse/close/resizing, focus and restore", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Open AI dock", exact: true }).click();
  const ai = page.getByRole("region", { name: "AI Studio" });
  await expect(ai).toBeVisible();
  await expect(page.getByRole("dialog", { name: "AI Studio" })).toHaveCount(0);
  await ai.getByRole("button", { name: "Add provider" }).click();
  await ai.getByRole("button", { name: "Chat", exact: true }).click();
  await ai.getByLabel("AI message").fill("A draft without network requests");
  await page.getByRole("button", { name: "Collapse Properties panel" }).click();
  await expect(ai).toBeHidden();
  await page.getByRole("button", { name: "Expand Properties panel" }).click();
  await expect(ai.getByLabel("AI message")).toHaveValue(
    "A draft without network requests",
  );
  const divider = page.getByRole("separator", {
    name: "Resize Properties panel",
  });
  const before = Number(await divider.getAttribute("aria-valuenow"));
  await divider.focus();
  await divider.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow", String(before + 10));
  await page.getByRole("button", { name: "Close Layers panel" }).click();
  await expect(page.locator(".layers-panel")).toBeHidden();
  await page.getByRole("button", { name: "Toggle Layers panel" }).click();
  await expect(page.locator(".layers-panel")).toBeVisible();
  await page.getByRole("button", { name: "Close Timeline panel" }).click();
  await expect(page.locator(".timeline")).toBeHidden();
  await page.getByRole("button", { name: "Toggle Timeline panel" }).click();
  await expect(page.locator(".timeline")).toBeVisible();
  await page.getByRole("button", { name: "Focus canvas" }).click();
  await expect(ai).toBeHidden();
  await expect(page.locator(".workspace-svg")).toBeVisible();
  await page.getByRole("button", { name: "Exit canvas focus" }).click();
  await expect(ai).toBeVisible();
});
