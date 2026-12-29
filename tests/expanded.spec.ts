import { test, expect } from "@playwright/test";
import { zipSync, strToU8 } from "fflate";
test("nested grouping and boolean geometry remain undoable", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "geometry.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><rect id="back" x="10" y="20" width="100" height="80" fill="#f00"/><rect id="front" x="50" y="30" width="100" height="80" fill="#00f"/></svg>',
    ),
  });
  await page.locator(".layer-name").filter({ hasText: "back" }).click();
  await page
    .locator(".layer-name")
    .filter({ hasText: "front" })
    .click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Object", exact: true }).click();
  await page
    .getByRole("button", { name: "Group selection · Ctrl+G", exact: true })
    .click();
  await expect(page.getByTitle("Collapse group")).toHaveCount(1);
  await page.getByRole("button", { name: "Object", exact: true }).click();
  await page.getByRole("button", { name: "Union", exact: true }).click();
  await expect(page.locator(".layer-name")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".layer-name")).toHaveCount(2);
});
test("brush studio creates an editable vector stroke and retains its layer", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Brush (J)", exact: true }).click();
  await expect(page.getByPlaceholder("Search brushes…")).toBeVisible();
  const a = await page.locator(".workspace-svg").boundingBox();
  if (!a) throw Error("Canvas unavailable");
  await page.mouse.move(a.x + a.width * 0.35, a.y + a.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width * 0.6, a.y + a.height * 0.55, {
    steps: 16,
  });
  await page.mouse.up();
  await expect(page.locator(".layer-name")).toHaveCount(1);
  const d = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  const file = await d;
  const path = await file.path();
  if (!path) throw Error("missing saved brush");
  const parsed = JSON.parse(
    await import("node:fs/promises").then((fs) => fs.readFile(path, "utf8")),
  );
  expect(parsed.boards[0].objects[0].brush).toBeTruthy();
});
const unsigned = (n: number) => {
  const out = [];
  do {
    let b = n & 127;
    n >>>= 7;
    if (n) b |= 128;
    out.push(b);
  } while (n);
  return out;
};
const signed = (n: number) => {
  const out = [];
  let more = true;
  while (more) {
    let b = n & 127;
    n >>= 7;
    more = !((n === 0 && (b & 64) === 0) || (n === -1 && (b & 64) !== 0));
    if (more) b |= 128;
    out.push(b);
  }
  return out;
};
const section = (id: number, p: number[]) => [id, ...unsigned(p.length), ...p];
const name = (s: string) => [...unsigned(s.length), ...strToU8(s)];
const body = (n: number) => {
  const b = [0, 0x41, ...signed(n), 0x0b];
  return [...unsigned(b.length), ...b];
};
function fixture() {
  const output = strToU8(
    JSON.stringify({
      operations: [
        {
          type: "create",
          kind: "rect",
          x: 80,
          y: 60,
          w: 180,
          h: 120,
          fill: "#8470ef",
          name: "Plugin test rectangle",
        },
      ],
    }),
  );
  const wasm = new Uint8Array([
    0,
    97,
    115,
    109,
    1,
    0,
    0,
    0,
    ...section(
      1,
      [
        3, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 2, 0x7f, 0x7f, 1, 0x7f, 0x60, 0, 1,
        0x7f,
      ],
    ),
    ...section(3, [3, 0, 1, 2]),
    ...section(5, [1, 1, 1, 4]),
    ...section(7, [
      4,
      ...name("memory"),
      2,
      0,
      ...name("alloc"),
      0,
      0,
      ...name("run"),
      0,
      1,
      ...name("result_len"),
      0,
      2,
    ]),
    ...section(10, [3, ...body(4096), ...body(0), ...body(output.length)]),
    ...section(11, [
      1,
      0,
      0x41,
      0,
      0x0b,
      ...unsigned(output.length),
      ...output,
    ]),
  ]);
  return zipSync({
    "manifest.json": strToU8(
      JSON.stringify({
        format: 1,
        id: "org.svgstudio.qa",
        name: "QA plugin",
        version: "1.0.0",
        apiVersion: 1,
        author: "Test",
        description: "QA",
        entry: "module.wasm",
        permissions: ["document.propose"],
      }),
    ),
    "module.wasm": wasm,
  });
}
test("real Wasm plugin worker proposes changes, only applied after approval", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Continue editing", exact: true })
    .click();
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await page
    .getByRole("button", { name: "Plugin Studio", exact: true })
    .click();
  const studio = page.getByRole("dialog", { name: "Plugin Studio" });
  await studio.locator("input[type=file]").setInputFiles({
    name: "qa.svgplugin",
    mimeType: "application/zip",
    buffer: Buffer.from(fixture()),
  });
  await page
    .getByRole("dialog", { name: "Confirm action" })
    .getByRole("button", { name: "Continue" })
    .click();
  await studio.getByRole("button", { name: "Enable for session" }).click();
  await studio.getByRole("button", { name: "Run with approval" }).click();
  await page
    .getByRole("dialog", { name: "Confirm action" })
    .getByRole("button", { name: "Continue" })
    .click();
  await expect(
    studio.getByText("Validated proposal. Review before applying."),
  ).toBeVisible();
  await expect(page.locator(".layer-name")).toHaveCount(0);
  await studio.getByRole("button", { name: "Apply checked" }).click();
  await studio.getByTitle("Close Plugin Studio").click();
  await expect(
    page.locator(".layer-name").filter({ hasText: "Plugin test rectangle" }),
  ).toHaveCount(1);
});
