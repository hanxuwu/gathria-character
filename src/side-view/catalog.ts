import studioCatalog from "../../docs/kling-studio-detail-fit/catalog.json" with { type: "json" };
import { wardrobeAssetUrl } from "../wardrobe/catalog-assets";
import bindings from "../../docs/kling-side-workspace/assets/source-bindings.json" with { type: "json" };
import landingCatalog from "../../docs/kling-landing-production/assets/catalog.json" with { type: "json" };
import landingEditions from "./landing-candidate-editions.json" with { type: "json" };
import type { WardrobeProject, WardrobeSelection } from "../wardrobe/contract";
import {
  addWardrobeAppearanceBank,
  createWardrobeProject,
} from "../wardrobe/project";
import { fetchSideAsset, SideSourceCache } from "./source-cache";

export type SideCharacterId = "male" | "female";
export type SideCollection =
  | "material"
  | "tailored"
  | "core-daily"
  | "studio-day"
  | "studio-evening"
  | "landing-candidate";
export type SideLookId =
  | "original"
  | "daily"
  | "wedding"
  | `studio32-${string}`;

export function isStudioSideCollection(collection: SideCollection): boolean {
  return collection === "studio-day" || collection === "studio-evening";
}
function studioGroup(id: SideCharacterId, collection: SideCollection) {
  const group = studioCatalog.groups.find(
    (g) => g.character === id && g.collection === collection,
  );
  if (!group) throw Error("无法识别这组侧视风格服装。");
  return group;
}

// Current presets carry the complete revision chain. Resolve it once so a
// paused or playing session needn't search every historical catalog per tick.
const previousEdition = new Map(
  studioCatalog.revisions.map(({ id, previousId }) => [id, previousId]),
);
const studioGroups = studioCatalog.groups.map((group) => {
  const garments = new Set<string>();
  for (const { selection } of group.presets) {
    let id: string | undefined =
      selection.top ?? selection.fullBody ?? undefined;
    while (id && !garments.has(id)) {
      garments.add(id);
      id = previousEdition.get(id);
    }
  }
  return { group, garments };
});

export interface SideLookPreset {
  id: SideLookId;
  name: string;
  selection: WardrobeSelection;
}
export const SIDE_CHARACTERS: ReadonlyArray<{
  id: SideCharacterId;
  name: string;
}> = [
  { id: "male", name: "Kling 男版 · 侧视" },
  { id: "female", name: "Kling 女版 · 侧视" },
];

const files = {
  male: {
    source: new URL(
      "../../docs/kling-side-workspace/assets/male.source.zip",
      import.meta.url,
    ).href,
    registration: new URL(
      "../../docs/kling-side-workspace/assets/male.registration.json",
      import.meta.url,
    ).href,
    garments: [
      new URL(
        "../../docs/kling-side-workspace/assets/male-top.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-workspace/assets/male-bottom.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-workspace/assets/male-shoes.garment.zip",
        import.meta.url,
      ).href,
    ],
  },
  female: {
    source: new URL(
      "../../docs/kling-side-workspace/assets/female.source.zip",
      import.meta.url,
    ).href,
    registration: new URL(
      "../../docs/kling-side-workspace/assets/female.registration.json",
      import.meta.url,
    ).href,
    garments: [
      new URL(
        "../../docs/kling-side-workspace/assets/female-top.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-workspace/assets/female-bottom.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-workspace/assets/female-shoes.garment.zip",
        import.meta.url,
      ).href,
    ],
  },
} as const;

// The reviewed registration belongs to the new collection only. Existing
// material banks and saved projects keep their original registration bytes.
const tailored = {
  male: {
    registration: new URL(
      "../../artwork/kling-side-expansion/templates/male.registration.json",
      import.meta.url,
    ).href,
    garments: [
      new URL(
        "../../docs/kling-side-expansion/assets/male-shirt.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-expansion/assets/male-trousers.garment.zip",
        import.meta.url,
      ).href,
    ],
    appearance: new URL(
      "../../docs/kling-side-expansion/assets/male.appearance.zip",
      import.meta.url,
    ).href,
  },
  female: {
    registration: new URL(
      "../../artwork/kling-side-expansion/templates/female.registration.json",
      import.meta.url,
    ).href,
    garments: [
      new URL(
        "../../docs/kling-side-expansion/assets/female-blouse.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/kling-side-expansion/assets/female-skirt.garment.zip",
        import.meta.url,
      ).href,
    ],
    appearance: new URL(
      "../../docs/kling-side-expansion/assets/female.appearance.zip",
      import.meta.url,
    ).href,
  },
} as const;

// New sleeve revisions share the accepted source, registration, lower garments
// and appearance bank. Older tailored projects remain self-contained and unchanged.
const coreDaily = {
  male: {
    ...tailored.male,
    garments: [
      new URL(
        "../../docs/core-look-release/side/assets/male-shirt.garment.zip",
        import.meta.url,
      ).href,
      tailored.male.garments[1],
    ],
  },
  female: {
    ...tailored.female,
    garments: [
      new URL(
        "../../docs/core-look-followup/side/assets/female-sleeve-root.garment.zip",
        import.meta.url,
      ).href,
      new URL(
        "../../docs/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip",
        import.meta.url,
      ).href,
      tailored.female.garments[1],
    ],
  },
} as const;
const coreDailyTops = {
  male: "core-side-male-shirt-v1",
  female: "core-side-female-continuous-sleeve-v3",
} as const;
// New catalog projects offer both revisions. An older self-contained project
// keeps its own available core garment, including after restoring Original.
const coreDailyTopEditions: Record<SideCharacterId, readonly string[]> = {
  male: [coreDailyTops.male],
  female: [coreDailyTops.female, "core-side-female-sleeve-root-v2"],
};

const LANDING_CHARACTER_ID = "kling-male-side-landing-candidate-v1";
const landing = {
  source: new URL(
    "../../docs/kling-landing-production/assets/male.source.zip",
    import.meta.url,
  ).href,
  registration: new URL(
    "../../docs/kling-landing-production/assets/male.registration.json",
    import.meta.url,
  ).href,
  garments: [
    new URL(
      "../../docs/kling-landing-production/assets/male-daily-top.garment.zip",
      import.meta.url,
    ).href,
    new URL(
      "../../docs/kling-landing-production/assets/male-daily-bottom.garment.zip",
      import.meta.url,
    ).href,
    new URL(
      "../../docs/kling-landing-production/assets/male-wedding-top.garment.zip",
      import.meta.url,
    ).href,
    new URL(
      "../../docs/kling-landing-production/assets/male-wedding-bottom.garment.zip",
      import.meta.url,
    ).href,
  ],
  appearance: new URL(
    "../../docs/kling-landing-production/assets/male.appearance.zip",
    import.meta.url,
  ).href,
} as const;

/** Saved projects embed their own source and garment bytes. Recognize only
 * frozen source/registration pairs, including previous candidate editions;
 * matching character or garment names alone never grant candidate identity. */
function isLandingCandidateProject(project: WardrobeProject): boolean {
  return (
    project.archive.config.characterId === LANDING_CHARACTER_ID &&
    project.registration.characterId === LANDING_CHARACTER_ID &&
    landingEditions.editions.some(
      (edition) =>
        edition.characterId === LANDING_CHARACTER_ID &&
        project.document.sourceSha256 === edition.sourceSha256 &&
        project.document.registrationSha256 === edition.registrationSha256 &&
        project.registration.sourceSha256 === edition.sourceSha256,
    )
  );
}

/** A fresh catalog load must use the current published pair, even though an
 * older, self-contained saved project remains valid for import. */
function isCurrentLandingCandidateProject(project: WardrobeProject): boolean {
  return (
    isLandingCandidateProject(project) &&
    landingCatalog.characterId === LANDING_CHARACTER_ID &&
    project.document.sourceSha256 === landingCatalog.sourceSha256 &&
    project.document.registrationSha256 === landingCatalog.registrationSha256
  );
}

export function sideCollectionAvailable(
  id: SideCharacterId,
  collection: SideCollection,
): boolean {
  return (
    (id === "male" || id === "female") &&
    (collection === "material" ||
      collection === "tailored" ||
      collection === "core-daily" ||
      isStudioSideCollection(collection) ||
      (collection === "landing-candidate" && id === "male"))
  );
}

function assertSideCollection(id: SideCharacterId, collection: SideCollection) {
  if (id !== "male" && id !== "female") throw Error("无法识别这个侧视人物。");
  if (collection === "landing-candidate" && id !== "male")
    throw Error("落地补帧候选目前仅提供男版。");
  if (!sideCollectionAvailable(id, collection))
    throw Error("无法识别这组服装。");
}

// Source packs are immutable and hash-bound. Garments and registration
// stay outside this cache so a newly published fitting edition is revalidated.
const sourceBytes = new SideSourceCache();

/** Every new material is bound to the exact side-view pack and registration. */
export async function loadSideProject(
  id: SideCharacterId,
  signal?: AbortSignal,
  collection: SideCollection = "material",
): Promise<WardrobeProject> {
  assertSideCollection(id, collection);
  signal?.throwIfAborted();
  const candidate = collection === "landing-candidate";
  const studio = isStudioSideCollection(collection)
    ? studioGroup(id, collection)
    : null;
  const asset = studio
    ? {
        registration: tailored[id].registration,
        garments: studio.items.map((item) => wardrobeAssetUrl(item.url)),
      }
    : candidate
      ? landing
      : collection === "core-daily"
        ? coreDaily[id]
        : collection === "tailored"
          ? tailored[id]
          : files[id];
  const appearanceUrl = candidate
    ? landing.appearance
    : collection === "tailored" || collection === "core-daily" || !!studio
      ? tailored[id].appearance
      : undefined;
  const controller = new AbortController();
  const cancel = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    // Fetch independent compressed assets together. Strict source, garment and
    // appearance validation below remains serial to bound decoded memory.
    const [source, registration, garments, appearance] = await Promise.all([
      sourceBytes.get(
        candidate ? landing.source : files[id].source,
        candidate ? landingCatalog.sourceSha256 : bindings[id].sha256,
        controller.signal,
      ),
      fetchSideAsset(asset.registration, controller.signal),
      Promise.all(
        asset.garments.map((url) => fetchSideAsset(url, controller.signal)),
      ),
      appearanceUrl
        ? fetchSideAsset(appearanceUrl, controller.signal)
        : undefined,
    ]);
    const project = await createWardrobeProject(
      source,
      registration,
      garments,
      {
        signal: controller.signal,
      },
    );
    if (studio) {
      if (
        project.document.sourceSha256 !== studio.sourceSha256 ||
        project.document.registrationSha256 !== studio.registrationSha256 ||
        project.items.length !== studio.items.length ||
        studio.items.some(
          (expected) =>
            !project.items.some(
              (item) =>
                item.manifest.id === expected.id &&
                item.manifest.slot === expected.slot &&
                item.sha256 === expected.sha256,
            ),
        )
      )
        throw Error("侧视风格服装与人物素材的绑定不匹配。");
    }
    if (candidate) {
      if (!isCurrentLandingCandidateProject(project))
        throw Error("落地补帧候选的原片或定位绑定不匹配。");
      const expected = Object.values(landingCatalog.garmentIds);
      if (
        project.items.length !== expected.length ||
        expected.some(
          (itemId) =>
            project.items.filter((item) => item.manifest.id === itemId)
              .length !== 1,
        )
      )
        throw Error("落地补帧候选的服装素材不完整。");
    }
    return appearance
      ? await addWardrobeAppearanceBank(project, appearance, {
          signal: controller.signal,
        })
      : project;
  } finally {
    signal?.removeEventListener("abort", cancel);
    // Failed imports abort sibling requests too. Shared source readers belonging
    // to a different call continue through their own independent signal.
    controller.abort();
  }
}

export function sideLookSelection(
  id: SideCharacterId,
  collection: SideCollection = "material",
  look: SideLookId = "daily",
): WardrobeSelection {
  assertSideCollection(id, collection);
  if (collection === "landing-candidate") {
    const selection =
      landingCatalog.presets[look as keyof typeof landingCatalog.presets];
    if (!selection) throw Error("无法识别这个候选搭配。");
    return { ...selection };
  }
  if (look === "original")
    return { top: null, bottom: null, shoes: null, fullBody: null };
  if (isStudioSideCollection(collection)) {
    const group = studioGroup(id, collection);
    const preset =
      look === "daily"
        ? group.presets[0]
        : group.presets.find((p) => p.id === look);
    if (!preset) throw Error("这组侧视服装没有对应搭配。");
    return { ...preset.selection };
  }
  if (look !== "daily") throw Error("这组服装没有对应的婚礼搭配。");
  if (collection === "tailored" || collection === "core-daily")
    return {
      top:
        collection === "core-daily"
          ? coreDailyTops[id]
          : id === "male"
            ? "side-male-oxford-shirt-v1"
            : "side-female-cream-blouse-v1",
      bottom:
        id === "male"
          ? "side-male-stone-trousers-v1"
          : "side-female-rose-skirt-v1",
      shoes: null,
      fullBody: null,
    };
  const style = id === "male" ? "seabreeze" : "apricot";
  return {
    top: `side-${id}-${style}-top-v1`,
    bottom: `side-${id}-${style}-bottom-v1`,
    shoes: `side-${id}-${style}-shoes-v1`,
    fullBody: null,
  };
}

export function sideLookPresets(
  id: SideCharacterId,
  collection: SideCollection = "material",
  project?: WardrobeProject,
): SideLookPreset[] {
  assertSideCollection(id, collection);
  if (isStudioSideCollection(collection))
    return [
      {
        id: "original",
        name: "原片服装",
        selection: { top: null, bottom: null, shoes: null, fullBody: null },
      },
      ...studioGroup(id, collection).presets.map((p) => ({
        ...p,
        id: p.id as SideLookId,
        selection: embeddedStudioSelection(project, p.selection),
      })),
    ];
  const looks: SideLookId[] =
    collection === "landing-candidate"
      ? ["original", "daily", "wedding"]
      : ["original", "daily"];
  const names: Record<"original" | "daily" | "wedding", string> = {
    original: "原版基础造型",
    daily: "日常搭配",
    wedding: "婚礼搭配",
  };
  return looks.map((look) => ({
    id: look,
    name: names[look as keyof typeof names],
    selection: sideLookSelection(id, collection, look),
  }));
}

/** Display classification only; imports are validated by the project parser. */
export function sideProjectCollection(
  project: WardrobeProject,
): SideCollection {
  if (isLandingCandidateProject(project)) return "landing-candidate";
  const selected =
    project.document.selection?.top ?? project.document.selection?.fullBody;
  let fallback: SideCollection | undefined;
  for (const { group, garments } of studioGroups) {
    if (
      project.document.sourceSha256 !== group.sourceSha256 ||
      project.document.registrationSha256 !== group.registrationSha256
    )
      continue;
    // A self-contained save may contain both groups. Only use the inventory
    // as a fallback when the user is no longer wearing a Studio outfit.
    for (const { manifest } of project.items) {
      if (!garments.has(manifest.id)) continue;
      if (manifest.id === selected) return group.collection as SideCollection;
      fallback ??= group.collection as SideCollection;
    }
  }
  if (fallback) return fallback;
  for (const { id } of SIDE_CHARACTERS) {
    if (
      project.document.sourceSha256 === bindings[id].sha256 &&
      project.archive.config.characterId === `kling-${id}-side-workspace-v1` &&
      project.items.some((item) =>
        coreDailyTopEditions[id].includes(item.manifest.id),
      )
    )
      return "core-daily";
  }
  return project.items.some((item) =>
    [
      "side-male-oxford-shirt-v1",
      "side-male-stone-trousers-v1",
      "side-female-cream-blouse-v1",
      "side-female-rose-skirt-v1",
    ].includes(item.manifest.id),
  )
    ? "tailored"
    : "material";
}

/** Use the best reviewed core revision actually embedded in this project.
 * Importing an old save never fetches a newer garment or disables its old daily
 * preset merely because the current catalog offers another revision. */
export function sideProjectLookSelection(
  project: WardrobeProject,
  look: SideLookId = "daily",
): WardrobeSelection {
  const id = sideIdentityOf(project);
  const collection = sideProjectCollection(project);
  if (isStudioSideCollection(collection) && look === "daily") {
    const available = sideLookPresets(id, collection, project).filter(
      (p) =>
        p.id !== "original" &&
        Object.values(p.selection).every(
          (v) => v === null || project.items.some((i) => i.manifest.id === v),
        ),
    );
    const current = available.find((p) =>
      (Object.keys(p.selection) as (keyof WardrobeSelection)[]).every(
        (slot) => p.selection[slot] === project.document.selection[slot],
      ),
    );
    if (current ?? available[0])
      return { ...(current ?? available[0]).selection };
  }
  const selection = sideLookSelection(id, collection, look);
  if (collection === "core-daily" && look === "daily") {
    const embedded = coreDailyTopEditions[id].find((edition) =>
      project.items.some((item) => item.manifest.id === edition),
    );
    if (embedded) selection.top = embedded;
  }
  return isStudioSideCollection(collection)
    ? embeddedStudioSelection(project, selection)
    : selection;
}

/** A saved V1 project stays self-contained. No automatic asset migration or fetch. */
function embeddedStudioSelection(
  project: WardrobeProject | undefined,
  selection: WardrobeSelection,
): WardrobeSelection {
  const result = { ...selection };
  if (!project || !result.top) return result;
  const visited = new Set<string>();
  let id = result.top;
  let available: string | undefined;
  while (!visited.has(id)) {
    if (project.items.some((i) => i.manifest.id === id)) {
      available ??= id;
      // A project can embed both old and new editions for comparison. Its
      // selected artwork still identifies this preset; recognizing the style
      // must not silently replace it with a newer embedded garment.
      if (project.document.selection.top === id) {
        available = id;
        break;
      }
    }
    visited.add(id);
    const previous = previousEdition.get(id);
    if (!previous) break;
    id = previous;
  }
  if (available) result.top = available;
  return result;
}

/** Call after the existing project importer has verified embedded bytes. */
export function sideIdentityOf(project: WardrobeProject): SideCharacterId {
  if (isLandingCandidateProject(project)) return "male";
  for (const { id } of SIDE_CHARACTERS) {
    if (
      project.document.sourceSha256 === bindings[id].sha256 &&
      project.archive.config.characterId === `kling-${id}-side-workspace-v1`
    )
      return id;
  }
  throw Error("这个项目不属于本轮侧视人物，请在原换装工作台中打开。");
}
