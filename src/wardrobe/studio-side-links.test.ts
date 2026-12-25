import { describe, expect, it } from "vitest";
import catalog from "../../docs/kling-studio-side/catalog.json";
import { studioOriginalPreset, studioSideLookUrl } from "./studio-side-links";

describe("Studio32 matching views", () => {
  it("routes every original design to its corresponding native side collection", () => {
    const ids = new Set<string>();
    for (const group of catalog.groups)
      for (const preset of group.presets) {
        ids.add(preset.id);
        const url = new URL(
          studioSideLookUrl(group.character, preset.id)!,
          "https://example.test/app/",
        );
        expect(url.pathname).toBe("/app/workbench.html");
        expect(url.searchParams.get("character")).toBe(group.character);
        expect(url.searchParams.get("collection")).toBe(group.collection);
        expect(url.searchParams.get("look")).toBe(preset.id);
        expect(studioOriginalPreset(group.character, preset.id)).toBe(
          preset.id,
        );
      }
    expect(ids.size).toBe(32);
  });
  it("does not route another character's clothes or arbitrary URL input", () => {
    const female = catalog.groups.find((g) => g.character === "female")!
      .presets[0].id;
    expect(studioSideLookUrl("male", female)).toBeNull();
    expect(studioOriginalPreset("male", female)).toBeUndefined();
    expect(studioSideLookUrl("male", "https://example.com/")).toBeNull();
    expect(studioOriginalPreset("female", null)).toBeUndefined();
  });
});
