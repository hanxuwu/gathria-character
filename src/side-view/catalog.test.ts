import { beforeEach, describe, expect, it, vi } from "vitest";
import bindings from "../../docs/kling-side-workspace/assets/source-bindings.json";
import studioCatalog from "../../docs/kling-studio-detail-fit/catalog.json";
import priorJawCatalog from "../../docs/kling-studio-jaw-fit/catalog.json";
import priorSeamCatalog from "../../docs/kling-studio-seam-finish/catalog.json";
import priorPoseCatalog from "../../docs/kling-studio-pose-fit/catalog.json";
import priorCuffCatalog from "../../docs/kling-studio-cuffs/catalog.json";
import priorStudioCatalog from "../../docs/kling-studio-shoulders/catalog.json";
import legacyStudioCatalog from "../../docs/kling-studio-side/catalog.json";
import landingCatalog from "../../docs/kling-landing-production/assets/catalog.json";
import landingEditions from "./landing-candidate-editions.json";
import type { WardrobeProject } from "../wardrobe/contract";

const mocked = vi.hoisted(() => ({
  source: vi.fn(),
  asset: vi.fn(),
  create: vi.fn(),
  appearance: vi.fn(),
}));
vi.mock("./source-cache", () => ({
  SideSourceCache: class {
    get = mocked.source;
  },
  fetchSideAsset: mocked.asset,
}));
vi.mock("../wardrobe/project", () => ({
  createWardrobeProject: mocked.create,
  addWardrobeAppearanceBank: mocked.appearance,
}));

import {
  type SideLookId,
  loadSideProject,
  sideCollectionAvailable,
  sideIdentityOf,
  sideLookPresets,
  sideLookSelection,
  sideProjectCollection,
  sideProjectLookSelection,
} from "./catalog";

function candidate(
  edition: Pick<
    typeof landingCatalog,
    "characterId" | "sourceSha256" | "registrationSha256"
  > = landingCatalog,
): WardrobeProject {
  return {
    archive: { config: { characterId: edition.characterId } },
    document: {
      sourceSha256: edition.sourceSha256,
      registrationSha256: edition.registrationSha256,
    },
    registration: {
      characterId: edition.characterId,
      sourceSha256: edition.sourceSha256,
    },
    items: Object.values(landingCatalog.garmentIds).map((id) => ({
      manifest: { id },
    })),
  } as unknown as WardrobeProject;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked.source.mockResolvedValue(new Uint8Array([1]));
  mocked.asset.mockResolvedValue(new Uint8Array([2]));
  mocked.create.mockResolvedValue(candidate());
  mocked.appearance.mockImplementation(async (project) => project);
});

describe("core daily revisions", () => {
  it.each(["male", "female"] as const)(
    "loads %s sleeve revisions without replacing source, lower garments or older presets",
    async (id) => {
      const old = sideLookSelection(id, "tailored");
      const revised = sideLookSelection(id, "core-daily");
      expect(revised.bottom).toBe(old.bottom);
      expect(revised.top).toBe(
        id === "male"
          ? "core-side-male-shirt-v1"
          : "core-side-female-continuous-sleeve-v3",
      );
      expect(sideLookSelection(id, "tailored")).toEqual(old);
      await loadSideProject(id, undefined, "core-daily");
      expect(mocked.source).toHaveBeenCalledWith(
        expect.stringContaining(
          `/kling-side-workspace/assets/${id}.source.zip`,
        ),
        bindings[id].sha256,
        expect.any(AbortSignal),
      );
      const urls = mocked.asset.mock.calls.map(([url]) => url as string);
      expect(urls).toContainEqual(
        expect.stringContaining(
          id === "male"
            ? "/core-look-release/side/assets/male-shirt.garment.zip"
            : "/core-look-followup/side/assets/female-sleeve-root.garment.zip",
        ),
      );
      expect(urls).toContainEqual(
        expect.stringContaining(
          `/kling-side-expansion/assets/${id}-${id === "male" ? "trousers" : "skirt"}.garment.zip`,
        ),
      );
      if (id === "female") {
        expect(urls).toContainEqual(
          expect.stringContaining(
            "/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip",
          ),
        );
      }
      expect(mocked.appearance).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps an offline V2-only save usable while new projects offer V3 and its older revision", () => {
    const project = candidate();
    project.archive.config.characterId = "kling-female-side-workspace-v1";
    project.document.sourceSha256 = bindings.female.sha256;
    project.items = [
      {
        manifest: { id: "core-side-female-sleeve-root-v2" },
        bytes: new Uint8Array([9, 8, 7]),
      },
      {
        manifest: { id: "side-female-rose-skirt-v1" },
        bytes: new Uint8Array([6, 5, 4]),
      },
    ] as unknown as WardrobeProject["items"];
    project.document.selection = {
      top: "core-side-female-sleeve-root-v2",
      bottom: "side-female-rose-skirt-v1",
      fullBody: null,
      shoes: null,
    };
    const old = structuredClone(project);
    expect(sideProjectCollection(project)).toBe("core-daily");
    expect(sideProjectLookSelection(project)).toEqual(old.document.selection);
    expect(sideProjectLookSelection(project, "original")).toEqual({
      top: null,
      bottom: null,
      fullBody: null,
      shoes: null,
    });
    expect(project).toEqual(old);
    expect(mocked.source).not.toHaveBeenCalled();
    expect(mocked.asset).not.toHaveBeenCalled();

    // An imported project with both assets may still keep V2 selected. Merely
    // offering the current daily button must not mutate that saved selection.
    project.items.push({
      manifest: { id: "core-side-female-continuous-sleeve-v3" },
    } as WardrobeProject["items"][number]);
    expect(sideProjectLookSelection(project).top).toBe(
      "core-side-female-continuous-sleeve-v3",
    );
    expect(project.document.selection).toEqual(old.document.selection);
    expect(project.items[0]).toEqual(old.items[0]);
  });

  it("does not expose the rejected female sleeve study as a built-in collection", async () => {
    expect(sideCollectionAvailable("female", "core-daily")).toBe(true);
    await loadSideProject("female", undefined, "core-daily");
    expect(
      mocked.asset.mock.calls.map(([url]) => url as string),
    ).not.toContainEqual(
      expect.stringContaining(
        "/core-look-release/side/assets/female-blouse.garment.zip",
      ),
    );
    const project = candidate();
    project.archive.config.characterId = "kling-female-side-workspace-v1";
    project.document.sourceSha256 = bindings.female.sha256;
    project.items = [
      { manifest: { id: "core-side-female-blouse-v1" } },
    ] as WardrobeProject["items"];
    expect(sideProjectCollection(project)).toBe("material");
  });

  it("does not turn an imported female garment name collision into a male-only collection", () => {
    const project = candidate();
    project.archive.config.characterId = "kling-female-side-workspace-v1";
    project.document.sourceSha256 = bindings.female.sha256;
    project.items = [
      { manifest: { id: "core-side-male-shirt-v1" } },
    ] as WardrobeProject["items"];
    expect(sideIdentityOf(project)).toBe("female");
    expect(sideProjectCollection(project)).toBe("material");
    expect(() =>
      sideLookSelection("female", sideProjectCollection(project)),
    ).not.toThrow();
  });

  it.each(["male", "female"] as const)(
    "recognizes a reopened %s revised collection before its shared lower garment",
    (id) => {
      const project = candidate();
      project.archive.config.characterId = `kling-${id}-side-workspace-v1`;
      project.document.sourceSha256 = bindings[id].sha256;
      project.items = [
        sideLookSelection(id, "core-daily").bottom,
        sideLookSelection(id, "core-daily").top,
      ].map((id) => ({ manifest: { id } })) as WardrobeProject["items"];
      expect(sideIdentityOf(project)).toBe(id);
      expect(sideProjectCollection(project)).toBe("core-daily");
      project.items.pop();
      expect(sideProjectCollection(project)).toBe("tailored");
    },
  );
});

describe("optional landing candidate catalog", () => {
  it("keeps the existing default daily choices and limits the candidate to male", () => {
    expect(sideLookSelection("male")).toEqual({
      top: "side-male-seabreeze-top-v1",
      bottom: "side-male-seabreeze-bottom-v1",
      shoes: "side-male-seabreeze-shoes-v1",
      fullBody: null,
    });
    expect(sideLookSelection("female", "tailored")).toEqual({
      top: "side-female-cream-blouse-v1",
      bottom: "side-female-rose-skirt-v1",
      shoes: null,
      fullBody: null,
    });
    expect(sideCollectionAvailable("male", "landing-candidate")).toBe(true);
    expect(sideCollectionAvailable("female", "landing-candidate")).toBe(false);
    expect(() => sideLookPresets("female", "landing-candidate")).toThrow(
      /仅提供男版/,
    );
  });

  it("offers independent original, daily, and wedding selections", () => {
    const presets = sideLookPresets("male", "landing-candidate");
    expect(presets.map((preset) => preset.id)).toEqual([
      "original",
      "daily",
      "wedding",
    ]);
    expect(presets[0].selection).toEqual({
      top: null,
      bottom: null,
      shoes: null,
      fullBody: null,
    });
    expect(presets[1].selection.top).toBe(landingCatalog.garmentIds.dailyTop);
    expect(presets[2].selection.top).toBe(landingCatalog.garmentIds.weddingTop);
    expect(presets[2].selection.bottom).toBe(
      landingCatalog.garmentIds.weddingBottom,
    );
    presets[1].selection.top = null;
    expect(sideLookSelection("male", "landing-candidate").top).toBe(
      landingCatalog.garmentIds.dailyTop,
    );
    expect(sideLookPresets("male").map((preset) => preset.id)).toEqual([
      "original",
      "daily",
    ]);
    expect(() => sideLookSelection("male", "material", "wedding")).toThrow(
      /婚礼/,
    );
  });

  it("requires exact source, registration, and character bindings for candidate identity", () => {
    expect(sideIdentityOf(candidate())).toBe("male");
    expect(sideProjectCollection(candidate())).toBe("landing-candidate");
    const changed = [
      (project: WardrobeProject) => {
        project.document.sourceSha256 = "f".repeat(64);
      },
      (project: WardrobeProject) => {
        project.document.registrationSha256 = "f".repeat(64);
      },
      (project: WardrobeProject) => {
        project.archive.config.characterId = "kling-male-side-workspace-v1";
      },
      (project: WardrobeProject) => {
        project.registration.sourceSha256 = "f".repeat(64);
      },
      (project: WardrobeProject) => {
        project.registration.characterId = "kling-male-side-workspace-v1";
      },
    ];
    for (const change of changed) {
      const project = candidate();
      change(project);
      expect(() => sideIdentityOf(project)).toThrow(/不属于/);
      expect(sideProjectCollection(project)).not.toBe("landing-candidate");
    }
  });

  it("does not classify legacy sources by candidate garment names", () => {
    for (const id of ["male", "female"] as const) {
      const project = candidate();
      project.document.sourceSha256 = bindings[id].sha256;
      project.archive.config.characterId = `kling-${id}-side-workspace-v1`;
      expect(sideIdentityOf(project)).toBe(id);
      expect(sideProjectCollection(project)).toBe("material");
    }
  });

  it.each(landingEditions.editions)(
    "recognizes self-contained $profileId imports only with their own registration",
    (edition) => {
      const project = candidate(edition);
      expect(sideIdentityOf(project)).toBe("male");
      expect(sideProjectCollection(project)).toBe("landing-candidate");
      for (const other of landingEditions.editions) {
        if (other.registrationSha256 === edition.registrationSha256) continue;
        const mixed = candidate(edition);
        mixed.document.registrationSha256 = other.registrationSha256;
        expect(() => sideIdentityOf(mixed)).toThrow(/不属于/);
        expect(sideProjectCollection(mixed)).not.toBe("landing-candidate");
      }
    },
  );

  it("rejects an archived edition returned by the current catalog loader", async () => {
    for (const edition of landingEditions.editions) {
      if (edition.sourceSha256 === landingCatalog.sourceSha256) continue;
      mocked.create.mockResolvedValueOnce(candidate(edition));
      await expect(
        loadSideProject("male", undefined, "landing-candidate"),
      ).rejects.toThrow(/绑定不匹配/);
    }
    expect(mocked.appearance).not.toHaveBeenCalled();
  });

  it("loads the separate source, four garment banks, registration, and appearance", async () => {
    const project = await loadSideProject(
      "male",
      undefined,
      "landing-candidate",
    );
    expect(sideIdentityOf(project)).toBe("male");
    expect(mocked.source).toHaveBeenCalledWith(
      expect.stringContaining(
        "/kling-landing-production/assets/male.source.zip",
      ),
      landingCatalog.sourceSha256,
      expect.any(AbortSignal),
    );
    expect(mocked.asset).toHaveBeenCalledTimes(6);
    expect(mocked.create.mock.calls[0][2]).toHaveLength(4);
    expect(mocked.appearance).toHaveBeenCalledTimes(1);
  });

  it("rejects female candidates before requesting assets", async () => {
    await expect(
      loadSideProject("female", undefined, "landing-candidate"),
    ).rejects.toThrow(/仅提供男版/);
    expect(mocked.source).not.toHaveBeenCalled();
    expect(mocked.asset).not.toHaveBeenCalled();
  });

  it("rejects an asset import with stale registration or missing garments", async () => {
    const stale = candidate();
    stale.document.registrationSha256 = "f".repeat(64);
    mocked.create.mockResolvedValueOnce(stale);
    await expect(
      loadSideProject("male", undefined, "landing-candidate"),
    ).rejects.toThrow(/绑定不匹配/);
    const missing = candidate();
    missing.items.pop();
    mocked.create.mockResolvedValueOnce(missing);
    await expect(
      loadSideProject("male", undefined, "landing-candidate"),
    ).rejects.toThrow(/不完整/);
    expect(mocked.appearance).not.toHaveBeenCalled();
  });

  it("still loads the original male source by default", async () => {
    await loadSideProject("male");
    expect(mocked.source).toHaveBeenCalledWith(
      expect.stringContaining("/kling-side-workspace/assets/male.source.zip"),
      bindings.male.sha256,
      expect.any(AbortSignal),
    );
    expect(mocked.create.mock.calls[0][2]).toHaveLength(3);
    expect(mocked.appearance).not.toHaveBeenCalled();
  });
});

describe("Studio32 native side outfits", () => {
  it.each([
    ["male", legacyStudioCatalog],
    ["male", priorPoseCatalog],
    ["male", priorSeamCatalog],
    ["male", priorJawCatalog],
    ["male", studioCatalog],
    ["female", studioCatalog],
  ] as const)(
    "follows the selected %s outfit across two embedded Studio groups",
    (character, saved) => {
      const day = studioCatalog.groups.find(
        (g) => g.character === character && g.collection === "studio-day",
      )!;
      const evening = saved.groups.find(
        (g) => g.character === character && g.collection === "studio-evening",
      )!;
      const looks = [day.presets[0], evening.presets[2]];
      const selected = new Set(
        looks.flatMap((p) => Object.values(p.selection)),
      );
      const project = {
        archive: {
          config: { characterId: `kling-${character}-side-workspace-v1` },
        },
        document: {
          sourceSha256: evening.sourceSha256,
          registrationSha256: evening.registrationSha256,
          selection: { ...looks[1].selection },
        },
        items: [...new Set([...day.items, ...evening.items].map((i) => i.id))]
          .filter((id) => selected.has(id))
          .map((id) => ({ manifest: { id } })),
      } as unknown as WardrobeProject;
      const before = structuredClone(project);
      expect(sideProjectCollection(project)).toBe("studio-evening");
      expect(sideProjectLookSelection(project)).toEqual(looks[1].selection);
      expect(
        sideProjectLookSelection(project, looks[1].id as SideLookId),
      ).toEqual(looks[1].selection);
      expect(project).toEqual(before);
      project.items.reverse();
      project.document.selection = { ...looks[0].selection };
      expect(sideProjectCollection(project)).toBe("studio-day");
      expect(sideProjectLookSelection(project)).toEqual(looks[0].selection);
      project.document.registrationSha256 = "a".repeat(64);
      expect(sideProjectCollection(project)).toBe("material");
      expect(mocked.asset).not.toHaveBeenCalled();
    },
  );
  it.each([
    legacyStudioCatalog,
    priorStudioCatalog,
    priorCuffCatalog,
    priorPoseCatalog,
    priorSeamCatalog,
    priorJawCatalog,
  ])(
    "keeps an explicitly selected older edition when the latest edition is also embedded",
    (catalog) => {
      const current = studioCatalog.groups.find(
        (g) => g.character === "male" && g.collection === "studio-day",
      )!;
      const previous = catalog.groups.find(
        (g) => g.character === "male" && g.collection === "studio-day",
      )!;
      const saved = previous.presets[3];
      const project = {
        archive: { config: { characterId: "kling-male-side-workspace-v1" } },
        document: {
          sourceSha256: current.sourceSha256,
          registrationSha256: current.registrationSha256,
          selection: { ...saved.selection },
        },
        items: [
          ...current.items,
          previous.items.find((i) => i.id === saved.selection.top)!,
        ].map((i) => ({ manifest: { id: i.id, slot: i.slot } })),
      } as unknown as WardrobeProject;
      const before = structuredClone(project);
      const presets = sideLookPresets("male", "studio-day", project);
      expect(presets.find((p) => p.id === saved.id)!.selection).toEqual(
        saved.selection,
      );
      expect(sideProjectLookSelection(project)).toEqual(saved.selection);
      expect(
        sideProjectLookSelection(project, saved.id as `studio32-${string}`),
      ).toEqual(saved.selection);
      // A different style still uses its own current edition; fresh catalog
      // choices are not downgraded by the presence of one older garment.
      const other = current.presets[4];
      expect(
        sideProjectLookSelection(project, other.id as `studio32-${string}`),
      ).toEqual(other.selection);
      expect(
        sideLookSelection(
          "male",
          "studio-day",
          saved.id as `studio32-${string}`,
        ),
      ).toEqual(current.presets.find((p) => p.id === saved.id)!.selection);
      expect(project).toEqual(before);
      expect(mocked.asset).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["V3", priorCuffCatalog, "studio-day"],
    ["V3", priorCuffCatalog, "studio-evening"],
    ["V4", priorPoseCatalog, "studio-day"],
    ["V4", priorPoseCatalog, "studio-evening"],
    ["V5", priorSeamCatalog, "studio-day"],
    ["V5", priorSeamCatalog, "studio-evening"],
    ["V6", priorJawCatalog, "studio-day"],
    ["V6", priorJawCatalog, "studio-evening"],
  ] as const)(
    "keeps %s saves usable after V7 collar and sleeve fitting",
    (_edition, catalog, collection) => {
      const group = catalog.groups.find(
        (g) => g.character === "male" && g.collection === collection,
      )!;
      const project = {
        archive: { config: { characterId: "kling-male-side-workspace-v1" } },
        document: {
          sourceSha256: group.sourceSha256,
          registrationSha256: group.registrationSha256,
          selection: { ...group.presets[7].selection },
        },
        items: group.items.map((i) => ({
          manifest: { id: i.id, slot: i.slot },
        })),
      } as unknown as WardrobeProject;
      const before = structuredClone(project);
      expect(sideProjectCollection(project)).toBe(collection);
      expect(sideProjectLookSelection(project)).toEqual(
        before.document.selection,
      );
      for (const p of group.presets)
        expect(
          sideProjectLookSelection(project, p.id as `studio32-${string}`),
        ).toEqual(p.selection);
      expect(project).toEqual(before);
      expect(mocked.asset).not.toHaveBeenCalled();
    },
  );
  it("keeps V2 shoulder saves usable after V3 contour publication", () => {
    const group = priorStudioCatalog.groups.find(
      (g) => g.character === "male" && g.collection === "studio-evening",
    )!;
    const project = {
      archive: { config: { characterId: "kling-male-side-workspace-v1" } },
      document: {
        sourceSha256: group.sourceSha256,
        registrationSha256: group.registrationSha256,
        selection: { ...group.presets[7].selection },
      },
      items: group.items.map((i) => ({ manifest: { id: i.id, slot: i.slot } })),
    } as unknown as WardrobeProject;
    const before = structuredClone(project);
    expect(sideProjectCollection(project)).toBe("studio-evening");
    expect(sideProjectLookSelection(project)).toEqual(
      before.document.selection,
    );
    for (const p of group.presets)
      expect(
        sideProjectLookSelection(project, p.id as `studio32-${string}`),
      ).toEqual(p.selection);
    expect(project).toEqual(before);
    expect(mocked.asset).not.toHaveBeenCalled();
  });
  it.each(["studio-day", "studio-evening"] as const)(
    "%s preserves every preset in a self-contained V1 project without downloading new garment editions",
    (collection) => {
      const group = legacyStudioCatalog.groups.find(
        (g) => g.character === "male" && g.collection === collection,
      )!;
      const project = {
        archive: { config: { characterId: "kling-male-side-workspace-v1" } },
        document: {
          sourceSha256: group.sourceSha256,
          registrationSha256: group.registrationSha256,
          selection: { ...group.presets[3].selection },
        },
        items: group.items.map((i) => ({
          manifest: { id: i.id, slot: i.slot },
        })),
      } as unknown as WardrobeProject;
      const before = structuredClone(project);
      expect(sideProjectCollection(project)).toBe(collection);
      expect(sideProjectLookSelection(project)).toEqual(
        before.document.selection,
      );
      for (const preset of sideLookPresets("male", collection, project).filter(
        (p) => p.id !== "original",
      )) {
        const legacy = group.presets.find((p) => p.id === preset.id)!;
        expect(preset.selection).toEqual(legacy.selection);
        expect(sideProjectLookSelection(project, preset.id)).toEqual(
          legacy.selection,
        );
        expect(sideLookSelection("male", collection, preset.id).top).toMatch(
          /-v7$/,
        );
      }
      expect(project).toEqual(before);
      expect(mocked.asset).not.toHaveBeenCalled();
      expect(mocked.source).not.toHaveBeenCalled();
    },
  );

  it.each(["male", "female"] as const)(
    "offers sixteen independently selectable %s styles",
    (character) => {
      const day = sideLookPresets(character, "studio-day");
      const evening = sideLookPresets(character, "studio-evening");
      expect(day).toHaveLength(9);
      expect(evening).toHaveLength(9);
      const choices = [...day, ...evening].filter((p) => p.id !== "original");
      expect(new Set(choices.map((p) => p.id)).size).toBe(16);
      for (const collection of ["studio-day", "studio-evening"] as const) {
        expect(sideCollectionAvailable(character, collection)).toBe(true);
        for (const preset of sideLookPresets(character, collection)) {
          expect(sideLookSelection(character, collection, preset.id)).toEqual(
            preset.selection,
          );
          if (preset.id !== "original")
            expect(
              preset.selection[character === "male" ? "top" : "fullBody"],
            ).toMatch(/^studio32-side-/);
        }
      }
    },
  );
  it("rejects a look from the wrong collection instead of substituting another design", () => {
    const look = sideLookPresets("female", "studio-evening")[1].id;
    expect(() => sideLookSelection("female", "studio-day", look)).toThrow(
      /对应搭配/,
    );
    expect(() => sideLookSelection("male", "studio-evening", look)).toThrow(
      /对应搭配/,
    );
    expect(() => sideLookSelection("male", "landing-candidate", look)).toThrow(
      /候选搭配/,
    );
  });
  it("rejects a fresh collection load with mismatched source bindings", async () => {
    mocked.create.mockResolvedValue(candidate());
    await expect(
      loadSideProject("female", undefined, "studio-day"),
    ).rejects.toThrow(/绑定不匹配/);
  });
});

it.each(["male", "female"] as const)(
  "pins %s Studio garment bytes as well as native bindings",
  async (character) => {
    const group = studioCatalog.groups.find(
      (g) => g.character === character && g.collection === "studio-day",
    )!;
    const project = {
      document: {
        sourceSha256: group.sourceSha256,
        registrationSha256: group.registrationSha256,
      },
      items: group.items.map((item) => ({
        manifest: { id: item.id, slot: item.slot },
        sha256: item.sha256,
      })),
    } as unknown as WardrobeProject;
    mocked.create.mockResolvedValue(project);
    expect(await loadSideProject(character, undefined, "studio-day")).toBe(
      project,
    );
    project.items[0].sha256 = "0".repeat(64);
    await expect(
      loadSideProject(character, undefined, "studio-day"),
    ).rejects.toThrow("绑定不匹配");
  },
);
