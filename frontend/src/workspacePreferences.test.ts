import { describe, it, expect } from "vitest";
import {
  defaultPreferences,
  normalizePreferences,
  exportPreferences,
  importPreferences,
  documentFromPreferences,
} from "./workspace";
import { activeBoard, parseDocument } from "./model";
import { themes, themeTokens, contrastRatio, themeFor } from "./themes";
import { workspaceLayout } from "./workspaceLayout";

describe("professional workspace preferences", () => {
  it("migrates older settings without forcing the old Studio startup", () => {
    const p = normalizePreferences({
      theme: "light",
      renderer: "gpu",
      leftWidth: 248,
      timeline: false,
    });
    expect(p).toMatchObject({
      theme: "light",
      renderer: "gpu",
      leftWidth: 248,
      timeline: false,
      startup: "home",
      rightVisible: true,
    });
    expect(p.gridSize).toBe(10);
  });
  it("validates bounds and excludes unknown fields including credentials", () => {
    const p = normalizePreferences({
      theme: "javascript:invalid",
      accent: "url(evil)",
      leftWidth: 1,
      rightWidth: 99999,
      gridSize: -4,
      nudge: NaN,
      defaultFps: 1000,
      defaultWidth: 0,
      providerKey: "secret",
      startup: "invalid",
      fontSize: 0,
    });
    expect(p).toMatchObject({
      theme: "dark",
      accent: "",
      leftWidth: 160,
      rightWidth: 660,
      gridSize: 2,
      nudge: 1,
      defaultFps: 120,
      defaultWidth: 1,
      startup: "home",
      fontSize: 11,
    });
    expect(Object.keys(p)).not.toContain("providerKey");
    expect(normalizePreferences(null)).toEqual(defaultPreferences);
  });
  it("round trips portable preferences, rejects invalid and oversized files", () => {
    const p = {
      ...defaultPreferences,
      theme: "ocean",
      accent: "#0066cc",
      gridSize: 32,
      leftCollapsed: true,
      startup: "studio" as const,
    };
    expect(importPreferences(exportPreferences(p))).toEqual(p);
    expect(() => importPreferences('{"version":3,"preferences":{}}')).toThrow();
    expect(() => importPreferences(" ".repeat(30001))).toThrow(/30 KB/);
  });
  it("creates valid new documents from preferences without altering existing artwork", () => {
    const p = {
      ...defaultPreferences,
      defaultWidth: 1200,
      defaultHeight: 800,
      defaultDuration: 12,
      defaultFps: 60,
      defaultBackground: "#123456",
    };
    const d = documentFromPreferences(p, "  Project  ");
    expect(d).toMatchObject({ name: "Project", duration: 12, fps: 60 });
    expect(activeBoard(d)).toMatchObject({
      width: 1200,
      height: 800,
      background: "#123456",
    });
    expect(parseDocument(JSON.stringify(d))).toEqual(d);
    expect(
      activeBoard(documentFromPreferences(defaultPreferences)).background,
    ).toBeUndefined();
  });
  it("provides readable preset and custom accents; follows system scheme", () => {
    expect(themes).toHaveLength(12);
    expect(new Set(themes.map((t) => t.id)).size).toBe(12);
    for (const theme of themes) {
      for (const accent of ["", "#ffffff", "#000000", "#3f664a"]) {
        const c = themeTokens(theme.id, false, accent).variables;
        expect(
          contrastRatio(c["--accent"], c["--panel"]),
          theme.id,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(c["--primary-bg"], c["--primary-text"]),
          theme.id,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(themeFor("system", true).mode).toBe("light");
    expect(themeFor("system", false).mode).toBe("dark");
  });
  it("reserves canvas space while respecting dock limits and collapse states", () => {
    const p = {
      ...defaultPreferences,
      leftWidth: 520,
      rightWidth: 660,
      timelineHeight: 580,
    };
    const compact = workspaceLayout(p, 800, 600, false);
    expect(compact.leftPx + compact.rightPx).toBeLessThanOrEqual(
      800 - 49 - 10 - 216,
    );
    expect(compact.leftPx).toBeGreaterThanOrEqual(160);
    expect(compact.rightPx).toBeGreaterThanOrEqual(230);
    expect(compact.timelinePx).toBeLessThanOrEqual(280);
    const single = workspaceLayout(
      { ...p, leftCollapsed: true },
      1440,
      900,
      false,
    );
    expect(single.rightPx).toBe(660);
    expect(single.rightMax).toBe(660);
    expect(workspaceLayout(p, 1440, 900, true).leftMax).toBe(520);
  });
});
