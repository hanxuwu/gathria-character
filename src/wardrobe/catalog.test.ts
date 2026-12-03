import { describe, expect, it, vi } from "vitest";
import catalog from "../../docs/kling-wardrobe/catalog.json";
import { readWardrobeCatalog } from "./catalog";
import { createWardrobeProject, importWardrobeProject } from "./project";
import { strToU8, zipSync } from "fflate";

function expanded(count: number) {
  const result = structuredClone(catalog);
  for (const character of result.characters) {
    const model = character.items[0];
    character.items = Array.from({ length: count }, (_, index) => ({
      ...model,
      id: `${character.key}-catalog-${index}`,
      url: `/catalog/${character.key}/${index}.zip`,
    }));
    character.presets = [
      {
        id: "last-choice",
        name: "Last choice",
        selection: {
          top: null,
          bottom: null,
          fullBody: null,
          shoes: null,
          [model.slot]: character.items.at(-1)!.id,
        },
      },
    ];
  }
  return result;
}
const local = (value: unknown) => {
  if (typeof value !== "string" || !value.startsWith("/"))
    throw Error("Not an application URL");
  return `https://example.test${value}`;
};

describe("wardrobe library metadata capacity", () => {
  it.each([65, 128])(
    "keeps and resolves every choice in a %i-item catalog",
    (count) => {
      const input = expanded(count);
      const result = readWardrobeCatalog(input, local);
      for (const character of result.characters) {
        expect(character.items).toHaveLength(count);
        expect(character.items.at(-1)?.url).toBe(
          `https://example.test/catalog/${character.key}/${count - 1}.zip`,
        );
        expect(Object.values(character.presets[0].selection)).toContain(
          `${character.key}-catalog-${count - 1}`,
        );
      }
      expect(input.characters[0].items[0].url).toBe("/catalog/male/0.zip");
    },
  );

  it("rejects a 129-item character before resolving or loading its assets", () => {
    const resolver = vi.fn(local);
    expect(() => readWardrobeCatalog(expanded(129), resolver)).toThrow(
      "invalid character",
    );
    expect(resolver).not.toHaveBeenCalled();
  });

  it("validates the last item and preset even beyond the previous 64-item boundary", () => {
    const duplicate = expanded(128);
    duplicate.characters[0].items[127].id = duplicate.characters[0].items[0].id;
    expect(() => readWardrobeCatalog(duplicate, local)).toThrow("invalid item");
    const missing = expanded(128);
    missing.characters[0].presets[0].selection.top = "missing-new-item";
    expect(() => readWardrobeCatalog(missing, local)).toThrow(
      "missing clothing",
    );
    const external = expanded(128);
    external.characters[0].items[127].url = "https://outside.test/clothing.zip";
    expect(() => readWardrobeCatalog(external, local)).toThrow(
      "Not an application URL",
    );
  });

  it("does not expand the embedded project's 16-garment admission limit", async () => {
    await expect(
      createWardrobeProject(
        new Uint8Array(),
        new Uint8Array(),
        Array.from({ length: 17 }, () => new Uint8Array()),
      ),
    ).rejects.toThrow("at most 16 garments");
    const overflow = zipSync({
      "document.json": strToU8("{}"),
      "source.character.zip": Uint8Array.of(0),
      "registration.json": strToU8("{}"),
      ...Object.fromEntries(
        Array.from({ length: 17 }, (_, i) => [
          `item-${i}.zip`,
          Uint8Array.of(0),
        ]),
      ),
    });
    await expect(importWardrobeProject(overflow)).rejects.toThrow(
      'Unexpected ZIP path "item-16.zip"',
    );
  });
});
