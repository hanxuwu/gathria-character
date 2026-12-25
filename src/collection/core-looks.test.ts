import { describe, expect, it } from "vitest";
import { CORE_LOOKS, coreLookFromQuery, coreLookHref } from "./core-looks";

describe("source-specific core look entries", () => {
  it("opens the requested wardrobe and side source without cross-fitting", () => {
    const original = coreLookFromQuery(
      new URLSearchParams(
        "character=female&mode=wardrobe&look=female-original-wedding",
      ),
    );
    expect(original).toMatchObject({
      character: "female",
      view: "original",
      mode: "wardrobe",
      presetId: "wedding-finished-collar",
    });
    const side = coreLookFromQuery(
      new URLSearchParams(
        "character=male&mode=side-view&collection=core-daily&look=male-side-day",
      ),
    );
    expect(side).toMatchObject({
      character: "male",
      view: "side",
      collection: "core-daily",
    });
    expect(
      coreLookFromQuery(
        new URLSearchParams(
          "character=female&mode=side-view&collection=core-daily&look=female-side-day",
        ),
      ),
    ).toMatchObject({ character: "female", collection: "core-daily" });
    for (const entry of CORE_LOOKS) {
      const target = new URL(coreLookHref(entry), "https://example.test");
      expect(target.pathname).toBe("/workbench.html");
      expect(coreLookFromQuery(target.searchParams)?.id).toBe(entry.id);
    }
  });
  it.each([
    "character=female&mode=wardrobe&look=male-original-day",
    "character=male&mode=side-view&collection=tailored&look=male-original-day",
    "character=male&mode=side-view&collection=landing-candidate&look=male-side-day",
    "character=male&mode=side-view&collection=tailored&look=male-side-day",
    "character=female&mode=side-view&collection=tailored&look=female-side-day",
    "character=male&mode=side-view&look=male-side-day",
    "character=male&mode=wardrobe&collection=tailored&look=male-original-day",
    "character=male&mode=wardrobe&look=https://untrusted.example/clothing.zip",
    "character=male&mode=wardrobe&look=male-original-day&look=male-original-wedding",
    "character=male&character=female&mode=wardrobe&look=male-original-day",
    "character=male&mode=wardrobe&mode=side-view&look=male-original-day",
    "character=male&mode=wardrobe",
  ])("ignores an unknown or conflicting entry: %s", (query) => {
    expect(coreLookFromQuery(new URLSearchParams(query))).toBeNull();
  });
});
