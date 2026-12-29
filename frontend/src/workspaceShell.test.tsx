import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeWorkspace } from "./HomeWorkspace";
import { SettingsPage } from "./SettingsPage";
import { AIStudio } from "./AIStudio";
import { DockResize } from "./DockResize";
import { defaultPreferences, documentFromPreferences } from "./workspace";

describe("workspace shell rendering", () => {
  const noop = () => {};
  it("renders Home without an editor or network dependency", () => {
    const markup = renderToStaticMarkup(
      <HomeWorkspace
        doc={documentFromPreferences(defaultPreferences)}
        ready
        saved
        prefs={defaultPreferences}
        resume={noop}
        create={noop}
        open={noop}
        importFile={noop}
        settings={noop}
        example={noop}
      />,
    );
    expect(markup).toContain("Home workspace");
    expect(markup).toContain("Create document");
    expect(markup).toContain("Continue editing");
    expect(markup).not.toContain("workspace-svg");
  });
  it("renders full-page Settings with theme and accessible palette controls", () => {
    const markup = renderToStaticMarkup(
      <SettingsPage prefs={defaultPreferences} change={noop} close={noop} />,
    );
    expect(markup).toContain("Workspace settings");
    expect(markup).toContain("Follow system");
    expect(markup).toContain("High contrast");
    expect(markup).toContain("Custom accent color");
    expect(markup).not.toContain('role="dialog"');
  });
  it("renders AI as nonmodal dock and a keyboard-accessible resize separator", () => {
    const markup = renderToStaticMarkup(
      <AIStudio
        doc={documentFromPreferences(defaultPreferences)}
        selected={[]}
        apply={noop}
        session={{ providers: [], current: "", messages: [] }}
        setSession={noop}
      />,
    );
    expect(markup).toContain('role="region" aria-label="AI Studio"');
    expect(markup).not.toContain("modal-backdrop");
    expect(markup).not.toContain('aria-modal="true"');
    expect(markup).toContain("Add provider");
    const handle = renderToStaticMarkup(
      <DockResize
        label="Resize Properties panel"
        axis="x"
        side={-1}
        value={320}
        min={230}
        max={660}
        reset={320}
        onChange={noop}
      />,
    );
    expect(handle).toContain('role="separator"');
    expect(handle).toContain('aria-valuenow="320"');
    expect(handle).toMatch(/tabindex="0"/i);
  });
});
