import { describe, expect, it } from "vitest";
import {
  catalog,
  filterIcons,
  iconContours,
  iconDefaults,
  iconGrid,
  iconLayers,
  iconSvg,
  iconZip,
} from "./iconCatalog";
import { newDocument, parseDocument, replaceObjects } from "./model";
import { commit, history, undo } from "./history";
import { unzipSync, strFromU8 } from "fflate";

describe("offline icon studio", () => {
  it("contains a licensed, unique catalog and searches names and categories", () => {
    expect(catalog.items.length).toBeGreaterThanOrEqual(1500);
    expect(new Set(catalog.items.map((i) => i.id)).size).toBe(
      catalog.items.length,
    );
    expect(catalog.license).toMatch(/Lucide Contributors/);
    expect(
      filterIcons("arrow left", "Arrows & navigation").some(
        (i) => i.id === "arrow-left",
      ),
    ).toBe(true);
    expect(
      filterIcons("arrow left", "All icons", new Set(["arrow-left"])).map(
        (i) => i.id,
      ),
    ).toEqual(["arrow-left"]);
    expect(filterIcons("not-a-real-icon!!", "All icons")).toHaveLength(0);
  });
  it("converts every catalog icon into valid, native editable contours", () => {
    for (const icon of catalog.items) {
      for (const node of icon.nodes) {
        expect(iconContours(node).length, icon.id).toBeGreaterThan(0);
      }
      const layers = iconLayers(icon, iconDefaults, 0, 0);
      expect(layers.length, icon.id).toBeGreaterThan(0);
      expect(
        layers.every(
          (s) =>
            s.kind === "path" &&
            s.points.length >= 2 &&
            !s.d &&
            s.strokeWidth === 8,
        ),
        icon.id,
      ).toBe(true);
      expect(
        () =>
          parseDocument(JSON.stringify(replaceObjects(newDocument(), layers))),
        icon.id,
      ).not.toThrow();
    }
  });
  it("places a selected set in grouped artboard cells, preserves settings and undoes atomically", () => {
    const icons = filterIcons("arrow left", "All icons").slice(0, 5);
    const s = {
      ...iconDefaults,
      size: 48,
      color: "#ff0000",
      weight: 1.5,
      cap: "square" as const,
    };
    const layers = iconGrid(icons, s, 320, 240);
    expect(new Set(layers.map((l) => l.groupPath![0].id)).size).toBe(
      icons.length,
    );
    expect(
      layers.every(
        (l) =>
          l.stroke === "#ff0000" &&
          l.strokeWidth === 3 &&
          l.appearance?.cap === "square",
      ),
    ).toBe(true);
    expect(
      layers.every(
        (l) => l.x >= 0 && l.y >= 0 && l.x + l.w <= 320 && l.y + l.h <= 240,
      ),
    ).toBe(true);
    const initial = newDocument(),
      h = commit(history(initial), replaceObjects(initial, layers));
    expect(undo(h).present).toEqual(initial);
    expect(() => iconGrid(icons, { ...s, size: 512 }, 320, 240)).toThrow(/fit/);
    expect(() => iconGrid(icons, { ...s, size: NaN }, 320, 240)).toThrow(
      /Invalid/,
    );
  });
  it("exports styled SVG files, reusable symbols and the complete license notice", () => {
    const icons = filterIcons("arrow left", "All icons").slice(0, 3);
    const s = { ...iconDefaults, color: "#123456", size: 64 };
    expect(iconSvg(icons[0], s)).toContain('width="64"');
    expect(iconSvg(icons[0], s)).toContain('stroke="#123456"');
    const zip = unzipSync(iconZip(icons, s));
    expect(Object.keys(zip)).toHaveLength(icons.length + 2);
    expect(strFromU8(zip["LICENSE.txt"])).toContain("MIT License");
    expect(strFromU8(zip["sprite.svg"])).toContain(
      '<symbol id="' + icons[0].id + '"',
    );
    expect(strFromU8(zip[icons[0].id + ".svg"])).toContain("<metadata>");
  });
});
