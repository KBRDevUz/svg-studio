import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";

test("offline icon library, favorites, vector insertion and export", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Icon Studio", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Icon Studio" });
  await expect(dialog.getByText(/1,544 total/)).toBeVisible();
  await dialog.getByLabel("Search icons").fill("arrow-left");
  const icon = dialog.getByRole("button", {
    name: "Select arrow-left",
    exact: true,
  });
  await icon.click();
  await expect(icon).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Add favorite" }).click();
  await dialog.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(
    dialog.getByRole("group", { name: "Icon results" }).getByRole("button"),
  ).toHaveCount(1);
  await dialog.getByLabel("Icon size", { exact: true }).fill("48");
  const pending = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "ZIP + sprite" }).click();
  const file = await pending;
  const zip = unzipSync(await readFile((await file.path())!));
  expect(strFromU8(zip["arrow-left.svg"])).toContain('width="48"');
  expect(strFromU8(zip["LICENSE.txt"])).toContain("Lucide");
  await dialog.getByRole("button", { name: "Insert 1 icon" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator(".layer-name").filter({ hasText: "arrow-left" }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(
    page.locator(".layer-name").filter({ hasText: "arrow-left" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Icon Studio", exact: true }).click();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "Select arrow-left", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
