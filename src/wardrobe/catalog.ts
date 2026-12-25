import type { KlingCharacterId } from "../consumer/kling-catalog";
import {
  validateAppearanceCatalogRevision,
  type AppearanceCatalogRevision,
} from "../appearance/upgrade";
import {
  validateAppearanceLibraryBanks,
  validateAppearanceStyleSummaries,
  type AppearanceLibraryBank,
  type AppearanceStyleSummary,
} from "../appearance/catalog";
import {
  WARDROBE_SLOTS,
  type WardrobeSelection,
  type WardrobeSlot,
} from "./contract";

/** Metadata choices only. Embedded projects retain the separate 16-item limit. */
export const WARDROBE_MAX_CATALOG_ITEMS = 128;

export interface CatalogItem {
  id: string;
  name: string;
  slot: WardrobeSlot;
  url: string;
  sha256?: string;
}
export interface CatalogCharacter {
  key: KlingCharacterId;
  name: string;
  characterId: string;
  sourceUrl: string;
  registrationUrl: string;
  templateUrl?: string;
  appearanceBankUrl?: string;
  appearanceRevision?: AppearanceCatalogRevision;
  appearanceStyles?: AppearanceStyleSummary[];
  appearanceLibraries?: AppearanceLibraryBank[];
  items: CatalogItem[];
  presets: Array<{ id: string; name: string; selection: WardrobeSelection }>;
}
export interface Catalog {
  version: 1;
  characters: CatalogCharacter[];
}
export function readWardrobeCatalog(
  value: unknown,
  resolveUrl: (value: unknown) => string,
): Catalog {
  const data = value as Partial<Catalog>;
  if (
    !data ||
    data.version !== 1 ||
    !Array.isArray(data.characters) ||
    data.characters.length !== 2
  )
    throw Error("This clothing library is not supported.");
  const seen = new Set<string>();
  const characters = data.characters.map((entry) => {
    if (
      !entry ||
      !["male", "female"].includes(entry.key) ||
      seen.has(entry.key) ||
      typeof entry.name !== "string" ||
      !Array.isArray(entry.items) ||
      // Catalog metadata is lazy-loaded; the embedded project still limits
      // itself to 16 actual garments and keeps its existing memory budgets.
      entry.items.length > WARDROBE_MAX_CATALOG_ITEMS ||
      !Array.isArray(entry.presets)
    )
      throw Error("The clothing library has an invalid character.");
    seen.add(entry.key);
    const ids = new Set<string>();
    const items = entry.items.map((item) => {
      if (
        !item ||
        typeof item.id !== "string" ||
        ids.has(item.id) ||
        typeof item.name !== "string" ||
        !WARDROBE_SLOTS.includes(item.slot) ||
        (item.sha256 !== undefined && !/^[a-f0-9]{64}$/.test(item.sha256))
      )
        throw Error("The clothing library has an invalid item.");
      ids.add(item.id);
      return { ...item, url: resolveUrl(item.url) };
    });
    const presets = entry.presets.map((preset) => {
      if (
        !preset ||
        typeof preset.id !== "string" ||
        typeof preset.name !== "string" ||
        !preset.selection
      )
        throw Error("The clothing library has an invalid outfit.");
      for (const slot of WARDROBE_SLOTS) {
        const id = preset.selection[slot];
        if (
          id !== null &&
          !items.some((item) => item.id === id && item.slot === slot)
        )
          throw Error("An outfit refers to missing clothing.");
      }
      if (
        preset.selection.fullBody &&
        (preset.selection.top || preset.selection.bottom)
      )
        throw Error(
          "A one-piece outfit cannot also select a separate top and bottom.",
        );
      return preset;
    });
    return {
      ...entry,
      characterId: entry.characterId ?? `kling-${entry.key}-motion-v1`,
      sourceUrl: resolveUrl(entry.sourceUrl),
      registrationUrl: resolveUrl(entry.registrationUrl),
      templateUrl: entry.templateUrl
        ? resolveUrl(entry.templateUrl)
        : undefined,
      appearanceBankUrl: entry.appearanceBankUrl
        ? resolveUrl(entry.appearanceBankUrl)
        : undefined,
      appearanceRevision: entry.appearanceRevision
        ? validateAppearanceCatalogRevision(entry.appearanceRevision)
        : undefined,
      appearanceStyles:
        entry.appearanceStyles === undefined
          ? undefined
          : validateAppearanceStyleSummaries(entry.appearanceStyles),
      appearanceLibraries:
        entry.appearanceLibraries === undefined
          ? undefined
          : validateAppearanceLibraryBanks(entry.appearanceLibraries).map(
              (bank) => ({ ...bank, url: resolveUrl(bank.url) }),
            ),
      items,
      presets,
    };
  });
  return { version: 1, characters };
}
