import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import * as sourcePng from "../core/baked-source";
import { BAKED_MAX_ARCHIVE_BYTES } from "../core/pack-v2";
import {
  decodeSourceRgbaPng,
  encodeSourceRgbaPng,
  type RgbaPng,
} from "../core/baked-source";
import {
  createBakedCharacterPack,
  readPortableCharacterPackArchive,
  validateBakedCharacterRecipe,
} from "../core/pack";
import { crc32 } from "../core/bounded-archive";
import profiles from "../core/gameplay-motion-profiles.json";
import type { GameplayMotion } from "../core/gameplay-motion";
import type { AppearanceBankManifest } from "../appearance/contract";
import type {
  BakedCharacterPackManifest,
  BakedCharacterRecipe,
} from "../core/types";
import {
  WARDROBE_ANCHORS,
  validateWardrobeGarmentManifest,
  type WardrobeGarmentManifest,
  type WardrobeProject,
  type WardrobeRegistration,
  type WardrobeSlot,
} from "./contract";
import {
  addWardrobeGarment,
  addWardrobeAppearanceBank,
  createWardrobeProject,
  exportWardrobeProject,
  importWardrobeProject,
  selectWardrobeAppearance,
  selectWardrobeGarment,
} from "./project";
import {
  createWardrobeCompositor,
  exportWardrobeCharacterPack,
  exportWardrobeFramePng,
  validateWardrobeAppearance,
} from "./compositor";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const rgba = (width: number, height: number, color: number[]): RgbaPng => ({
  width,
  height,
  colorChunks: [],
  pixels: new Uint8Array(
    Array.from({ length: width * height }, () => color).flat(),
  ),
});
const pixel = (image: RgbaPng, x: number, y: number) =>
  Array.from(
    image.pixels.subarray(
      (y * image.width + x) * 4,
      (y * image.width + x + 1) * 4,
    ),
  );

async function withAppearance(
  project: WardrobeProject,
): Promise<WardrobeProject> {
  const patch = rgba(2, 1, [200, 120, 50, 128]);
  patch.pixels.set([180, 130, 90, 255], 4);
  const ids = project.registration.frames.map((frame) => frame.frameId);
  const anchors = {
    headCenter: { x: 3, y: 0.5 },
    crown: { x: 3, y: 0 },
    chin: { x: 3, y: 1 },
    nearEye: { x: 2, y: 0.5 },
    farEye: { x: 4, y: 0.5 },
    mouth: { x: 3, y: 0.75 },
  };
  const manifest: AppearanceBankManifest = {
    format: "gathria-sprite-appearance-bank",
    version: 1,
    id: "fixture-head",
    name: "Fixture head appearance",
    sourceSha256: project.document.sourceSha256,
    registrationSha256: project.document.registrationSha256,
    characterId: project.registration.characterId,
    frameWidth: 6,
    frameHeight: 6,
    padding: { left: 1, top: 2, right: 1, bottom: 0 },
    poses: project.registration.frames.map((frame) => ({
      frameId: frame.frameId,
      sourceFrame: frame.sourceFrame,
      anchors,
      headBounds: { x: 0, y: 0, width: 6, height: 1 },
      hairBounds: { x: 0, y: -2, width: 6, height: 3 },
      facePolygon: [
        { x: 2, y: 0 },
        { x: 3, y: 0 },
        { x: 3, y: 1 },
        { x: 2, y: 1 },
      ],
      foreground: [],
    })),
    pages: [
      {
        file: "patches-0.png",
        maskFile: "ownership-0.png",
        width: 2,
        height: 1,
      },
    ],
    styles: [
      {
        id: "soft-crop",
        name: "Soft crop",
        slot: "hair",
        layers: [
          {
            role: "hair-front",
            frames: ids.map((frameId) => ({
              frameId,
              mode: "paint",
              page: 0,
              rect: { x: 0, y: 0, width: 1, height: 1 },
              offset: { x: 2, y: -1 },
            })),
          },
        ],
      },
      {
        id: "gentle",
        name: "Gentle smile",
        slot: "face",
        layers: [
          {
            role: "face",
            frames: ids.map((frameId, index) =>
              index === 1
                ? { frameId, mode: "source", reason: "Preserve original blink" }
                : {
                    frameId,
                    mode: "paint",
                    page: 0,
                    rect: { x: 1, y: 0, width: 1, height: 1 },
                    offset: { x: 2, y: 0 },
                  },
            ),
          },
        ],
      },
    ],
    provenance:
      "Authored head fixture; original source pixels and poses preserved.",
  };
  return addWardrobeAppearanceBank(
    project,
    zipSync({
      "manifest.json": strToU8(JSON.stringify(manifest)),
      "patches-0.png": encodeSourceRgbaPng(patch),
      "ownership-0.png": encodeSourceRgbaPng(rgba(2, 1, [255, 255, 255, 255])),
    }),
  );
}

async function fixture(multipage = true): Promise<WardrobeProject> {
  const sheet = {
    file: "spritesheet.png" as const,
    width: 6,
    height: 6,
    frameWidth: 6,
    frameHeight: 6,
    columns: 1,
    rows: 1,
  };
  const common = {
    format: "gathria-character-pack" as const,
    name: "Wardrobe source fixture",
    generator: "source-test",
    spritesheet: sheet,
    animations: {
      idle: { frames: [7], fps: 2, loop: true },
      walk: { frames: [7, 7, 29], fps: 12, loop: true },
      run: { frames: [29, 7], fps: 24, loop: true },
      jump: { frames: [7, 29, 29, 7], fps: 24, loop: false },
      celebrate: { frames: [29], fps: 4, loop: true },
    },
    anchor: {
      x: 3,
      y: 6,
      units: "pixels" as const,
      origin: "top-left" as const,
    },
    facing: {
      native: "right" as const,
      right: "none" as const,
      left: "mirror-x" as const,
    },
    scale: {
      pixelArt: false as const,
      recommended: 1,
      integerOnly: false as const,
    },
    capabilities: {
      renderMode: "baked" as const,
      editableAppearance: false as const,
    },
    configuration: "character.json" as const,
  };
  const manifest: BakedCharacterPackManifest = multipage
    ? {
        ...common,
        schemaVersion: 3,
        additionalSheets: [{ ...sheet, file: "spritesheet-1.png" }],
        frames: [7, 29].map((id, page) => ({
          id,
          page,
          x: 0,
          y: 0,
          width: 6,
          height: 6,
        })),
      }
    : {
        ...common,
        schemaVersion: 2,
        spritesheet: { ...sheet, width: 12, columns: 2 },
        frames: [7, 29].map((id, i) => ({
          id,
          x: i * 6,
          y: 0,
          width: 6,
          height: 6,
        })),
      };
  const config: BakedCharacterRecipe = {
    format: "gathria-baked-character",
    schemaVersion: 1,
    name: manifest.name,
    characterId: "wardrobe-source",
    source: {
      kind: "video-extraction",
      name: "source.mp4",
      sha256: "1".repeat(64),
    },
    provenance: "Original video source body, no authored garment yet.",
    derivation: {
      method: "Original frames 100 and 101.",
      frames: manifest.frames.map((frame, i) => ({
        frameId: frame.id,
        sourceFrame: 100 + i,
        timeSeconds: (100 + i) / 24,
      })),
    },
    sourceMetadata: {
      motionFlow: { preservedFixture: true },
      custom: ["kept", 12],
    },
  };
  const pages = multipage
    ? [rgba(6, 6, [110, 90, 70, 255]), rgba(6, 6, [80, 100, 120, 255])]
    : [rgba(12, 6, [110, 90, 70, 255])];
  // These uncovered alpha and RGB bytes must not pass through Canvas rounding.
  pages[0].pixels.set([217, 37, 9, 63], (4 * pages[0].width + 4) * 4);
  pages[0].pixels.set([91, 76, 53, 0], (4 * pages[0].width + 5) * 4);
  // Anti-aliased head edges are protected as strictly as opaque face pixels.
  for (const frame of manifest.frames) {
    const page = pages[frame.page ?? 0];
    page.pixels.set(
      [239, 173, 117, 31],
      (frame.y * page.width + frame.x + 1) * 4,
    );
  }
  const pngs = pages.map(
    (page) => new Blob([encodeSourceRgbaPng(page)], { type: "image/png" }),
  );
  const pack = new Uint8Array(
    await (
      await createBakedCharacterPack(config, manifest, pngs[0], pngs.slice(1))
    ).arrayBuffer(),
  );
  const registration: WardrobeRegistration = {
    format: "gathria-wardrobe-registration",
    version: 1,
    sourceSha256: sha(pack),
    characterId: config.characterId,
    frameWidth: 6,
    frameHeight: 6,
    anchor: { x: 3, y: 6 },
    frames: manifest.frames.map((frame, i) => ({
      frameId: frame.id,
      sourceFrame: 100 + i,
      points: Object.fromEntries(
        WARDROBE_ANCHORS.map((name) => [
          name,
          {
            x: 3,
            y: 3,
            visibility: "visible",
            confidence: 1,
            method: "Fixture anchor",
          },
        ]),
      ) as WardrobeRegistration["frames"][number]["points"],
      protected: [
        {
          label: "head",
          polygon: [
            { x: 0, y: 0 },
            { x: 6, y: 0 },
            { x: 6, y: 1 },
            { x: 0, y: 1 },
          ],
        },
        {
          label: "nearHand",
          polygon: [
            { x: 0, y: 2 },
            { x: 1, y: 2 },
            { x: 1, y: 4 },
            { x: 0, y: 4 },
          ],
        },
      ],
    })),
  };
  return createWardrobeProject(pack, strToU8(JSON.stringify(registration)));
}

function garment(
  project: WardrobeProject,
  id = "casual-top",
  slot: WardrobeSlot = "top",
  color = [12, 67, 89, 180],
  protectedFrame?: number,
): Uint8Array {
  const patch = rgba(3, 4, [0, 0, 0, 0]);
  const ownership = rgba(3, 4, [0, 0, 0, 0]);
  for (const start of [0, 6]) {
    for (const [index, value] of [
      [start, color],
      [start + 1, [0, 0, 0, 0]],
      [start + 3, [91, 37, 151, 255]],
    ] as const) {
      patch.pixels.set(value, index * 4);
      ownership.pixels.set([255, 255, 255, 255], index * 4);
    }
  }
  const manifest: WardrobeGarmentManifest = {
    format: "gathria-sprite-garment",
    version: 1,
    id,
    name: `Test ${id}`,
    slot,
    sourceSha256: project.document.sourceSha256,
    registrationSha256: project.document.registrationSha256,
    characterId: project.registration.characterId,
    frameWidth: 6,
    frameHeight: 6,
    pages: [
      {
        file: "patches-0.png",
        maskFile: "ownership-0.png",
        width: 3,
        height: 4,
      },
    ],
    frames: project.registration.frames.map((frame, i) => ({
      frameId: frame.frameId,
      page: 0,
      rect: { x: 0, y: i * 2, width: 3, height: 2 },
      offset: { x: 1, y: frame.frameId === protectedFrame ? 0 : 2 },
    })),
    provenance: "Authored test garment, not original video clothing.",
  };
  return zipSync({
    "manifest.json": strToU8(JSON.stringify(manifest)),
    "patches-0.png": encodeSourceRgbaPng(patch),
    "ownership-0.png": encodeSourceRgbaPng(ownership),
  });
}

function reviewedSleeve(
  project: WardrobeProject,
  slot: "top" | "bottom" = "top",
): Uint8Array {
  const files = unzipSync(garment(project, "reviewed-sleeve", slot));
  const m = JSON.parse(
    new TextDecoder().decode(files["manifest.json"]),
  ) as WardrobeGarmentManifest;
  m.version = 2;
  m.frames[0].offset.x = 0;
  m.handProtectionReviews = [
    {
      frameId: 7,
      label: "nearHand",
      polygon: [
        { x: 0, y: 3 },
        { x: 1, y: 3 },
        { x: 1, y: 4 },
        { x: 0, y: 4 },
      ],
      reason:
        slot === "bottom"
          ? "The broad hand polygon includes the trousers behind the fist; retain the actual fist."
          : "The proximal pixel belongs to the sleeved forearm; retain the distal fist.",
    },
  ];
  for (const file of ["patches-0.png", "ownership-0.png"]) {
    const image = decodeSourceRgbaPng(files[file]);
    image.pixels.fill(0, 3 * 4, 4 * 4); // Distal hand stays protected and unowned.
    files[file] = encodeSourceRgbaPng(image);
  }
  files["manifest.json"] = strToU8(JSON.stringify(m));
  return zipSync(files);
}

describe("registered wardrobe composition", () => {
  it("bounds hand reviews by distinct registered hands instead of an arbitrary 32-pose cap", async () => {
    const project = await fixture();
    const registration: WardrobeRegistration = {
      ...project.registration,
      frames: Array.from({ length: 33 }, (_, frameId) => ({
        ...project.registration.frames[0],
        frameId,
      })),
    };
    const hash = sha(strToU8(JSON.stringify(registration)));
    const files = unzipSync(reviewedSleeve(project, "bottom"));
    const manifest = JSON.parse(
      new TextDecoder().decode(files["manifest.json"]),
    ) as WardrobeGarmentManifest;
    manifest.registrationSha256 = hash;
    manifest.frames = registration.frames.map(({ frameId }) => ({
      ...manifest.frames[0],
      frameId,
    }));
    manifest.handProtectionReviews = registration.frames.map(({ frameId }) => ({
      ...manifest.handProtectionReviews![0],
      frameId,
    }));
    expect(
      validateWardrobeGarmentManifest(manifest, registration, hash)
        .handProtectionReviews,
    ).toHaveLength(33);
    manifest.handProtectionReviews.push(manifest.handProtectionReviews[0]);
    expect(() =>
      validateWardrobeGarmentManifest(manifest, registration, hash),
    ).toThrow(/Hand protection reviews/);
  });

  it.each(["top", "bottom"] as const)(
    "keeps a reviewed %s local to one garment and pose, preserves the fist, and round-trips its review",
    async (slot) => {
      const original = await fixture();
      const originalRenderer = await createWardrobeCompositor(original);
      const source = originalRenderer.renderFrame(7);
      originalRenderer.dispose();
      const project = selectWardrobeGarment(
        await addWardrobeGarment(original, reviewedSleeve(original, slot)),
        slot,
        "reviewed-sleeve",
      );
      const reopened = await importWardrobeProject(
        await exportWardrobeProject(project),
      );
      expect(reopened.registrationBytes).toEqual(original.registrationBytes);
      expect(reopened.source).toEqual(original.source);
      expect(reopened.archive.manifest.animations).toEqual(
        original.archive.manifest.animations,
      );
      expect(reopened.items[0].manifest.handProtectionReviews).toEqual(
        project.items[0].manifest.handProtectionReviews,
      );
      const renderer = await createWardrobeCompositor(reopened);
      expect(pixel(renderer.renderFrame(7), 0, 2)).toEqual([12, 67, 89, 180]);
      expect(pixel(renderer.renderFrame(7), 0, 3)).toEqual(pixel(source, 0, 3));
      for (let x = 0; x < 6; x++)
        expect(pixel(renderer.renderFrame(7), x, 0)).toEqual(
          pixel(source, x, 0),
        );
      const pack = readPortableCharacterPackArchive(
        await exportWardrobeCharacterPack(reopened),
      );
      expect(pack.config.sourceMetadata?.wardrobe).toMatchObject({
        items: [
          {
            garmentVersion: 2,
            handProtectionReviewSummary: {
              count: 1,
              sha256: sha(
                strToU8(
                  JSON.stringify({
                    format: "gathria-hand-protection-reviews",
                    version: 1,
                    reviews: project.items[0].manifest.handProtectionReviews,
                  }),
                ),
              ),
              encoding: "gathria-hand-protection-reviews-v1",
            },
          },
        ],
      });
      expect(pack.config.derivation.method).toContain(
        "Selected garment hand-boundary reviews permit clothing",
      );
      expect(pack.config.derivation.method).not.toContain(
        "reassign proximal forearm pixels to sleeves",
      );
      // Existing baked packs with the former inline polygons still import.
      const oldConfig = structuredClone(pack.config);
      const oldMetadata = oldConfig.sourceMetadata!.wardrobe as any;
      delete oldMetadata.items[0].handProtectionReviewSummary;
      oldMetadata.items[0].handProtectionReviews =
        project.items[0].manifest.handProtectionReviews;
      const oldPack = readPortableCharacterPackArchive(
        new Uint8Array(
          await (
            await createBakedCharacterPack(
              oldConfig,
              pack.manifest,
              new Blob([pack.png], { type: "image/png" }),
              pack.additionalPngs?.map(
                (png) => new Blob([png], { type: "image/png" }),
              ),
            )
          ).arrayBuffer(),
        ),
      );
      expect(oldPack.config.sourceMetadata).toEqual(oldConfig.sourceMetadata);
      expect(oldPack.png).toEqual(pack.png);
      renderer.dispose();
      const ordinary = unzipSync(reviewedSleeve(original, slot));
      const m = JSON.parse(new TextDecoder().decode(ordinary["manifest.json"]));
      m.version = 1;
      delete m.handProtectionReviews;
      ordinary["manifest.json"] = strToU8(JSON.stringify(m));
      const old = selectWardrobeGarment(
        await addWardrobeGarment(original, zipSync(ordinary)),
        slot,
        "reviewed-sleeve",
      );
      const oldRenderer = await createWardrobeCompositor(old);
      expect(() => oldRenderer.renderFrame(7)).toThrow(/nearHand/);
      oldRenderer.dispose();
    },
  );

  it("exports long reviewed top and bottom clips without copying thousands of polygon nodes into baked metadata", async () => {
    const base = await fixture(false);
    if (base.archive.manifest.schemaVersion !== 2)
      throw Error("Expected single-page fixture");
    const count = 40;
    const frames = Array.from({ length: count }, (_, id) => ({
      id,
      x: id * 6,
      y: 0,
      width: 6,
      height: 6,
    }));
    const manifest = {
      ...base.archive.manifest,
      spritesheet: {
        ...base.archive.manifest.spritesheet,
        width: count * 6,
        columns: count,
      },
      frames,
    };
    const config = {
      ...base.archive.config,
      derivation: {
        ...base.archive.config.derivation,
        frames: frames.map(({ id }) => ({
          frameId: id,
          sourceFrame: id,
          timeSeconds: id / 24,
        })),
      },
    };
    const source = new Uint8Array(
      await (
        await createBakedCharacterPack(
          config,
          manifest,
          new Blob(
            [encodeSourceRgbaPng(rgba(count * 6, 6, [110, 90, 70, 255]))],
            { type: "image/png" },
          ),
        )
      ).arrayBuffer(),
    );
    const registration = {
      ...base.registration,
      sourceSha256: sha(source),
      frames: frames.map(({ id }) => ({
        ...base.registration.frames[0],
        frameId: id,
        sourceFrame: id,
      })),
    };
    let project = await createWardrobeProject(
      source,
      strToU8(JSON.stringify(registration)),
    );
    const corners = [
      { x: 0, y: 3 },
      { x: 1, y: 3 },
      { x: 1, y: 4 },
      { x: 0, y: 4 },
    ];
    const polygon = corners.flatMap((a, index) => {
      const b = corners[(index + 1) % corners.length];
      return Array.from({ length: 16 }, (_, i) => ({
        x: a.x + ((b.x - a.x) * i) / 16,
        y: a.y + ((b.y - a.y) * i) / 16,
      }));
    });
    for (const slot of ["bottom", "top"] as const) {
      const files = unzipSync(reviewedSleeve(base, slot));
      const item = JSON.parse(
        new TextDecoder().decode(files["manifest.json"]),
      ) as WardrobeGarmentManifest;
      item.id = `reviewed-${slot}`;
      item.sourceSha256 = project.document.sourceSha256;
      item.registrationSha256 = project.document.registrationSha256;
      item.frames = frames.map(({ id }) => ({
        ...item.frames[0],
        frameId: id,
      }));
      item.handProtectionReviews = frames.map(({ id }) => ({
        frameId: id,
        label: "nearHand",
        polygon,
        reason:
          "Retain the actual hand while clothing covers the reviewed source surface behind it.",
      }));
      files["manifest.json"] = strToU8(JSON.stringify(item));
      project = selectWardrobeGarment(
        await addWardrobeGarment(project, zipSync(files)),
        slot,
        item.id,
      );
    }
    const saved = await importWardrobeProject(
      await exportWardrobeProject(project),
    );
    expect(saved.items.map((item) => item.bytes)).toEqual(
      project.items.map((item) => item.bytes),
    );
    for (const item of saved.items)
      expect(item.manifest.handProtectionReviews).toHaveLength(count);
    const pack = readPortableCharacterPackArchive(
      await exportWardrobeCharacterPack(saved),
    );
    const metadata = pack.config.sourceMetadata!.wardrobe as any;
    expect(metadata.items).toHaveLength(2);
    for (const item of metadata.items) {
      expect(item.handProtectionReviews).toBeUndefined();
      expect(item.handProtectionReviewSummary.count).toBe(count);
      expect(item.handProtectionReviewSummary.sha256).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(
      new TextEncoder().encode(JSON.stringify(pack.config.sourceMetadata))
        .length,
    ).toBeLessThan(4096);
    // This is the former failure: two otherwise legal long clips exceed the
    // generic metadata complexity limit when full review vertices are copied.
    expect(() =>
      validateBakedCharacterRecipe(
        {
          ...pack.config,
          sourceMetadata: {
            wardrobe: {
              items: saved.items.map((item) => ({
                handProtectionReviews: item.manifest.handProtectionReviews,
              })),
            },
          },
        },
        pack.manifest,
      ),
    ).toThrow(/too deeply nested or complex/);
    expect(pack.manifest.animations).toEqual(manifest.animations);
    expect(pack.manifest.facing).toEqual(manifest.facing);
    expect(pack.manifest.anchor).toEqual(manifest.anchor);
    expect(pack.config.derivation.frames).toEqual(config.derivation.frames);
    const renderer = await createWardrobeCompositor(saved),
      image = decodeSourceRgbaPng(pack.png);
    try {
      for (const frame of frames) {
        const expected = renderer.renderFrame(frame.id);
        for (let y = 0; y < 6; y++)
          for (let x = 0; x < 6; x++)
            expect(pixel(image, frame.x + x, y)).toEqual(pixel(expected, x, y));
      }
    } finally {
      renderer.dispose();
    }
  });

  it.each(["top", "bottom"] as const)(
    "rejects invalid %s hand reviews and retains actual hand protection",
    async (slot) => {
      const project = await fixture();
      for (const mutate of [
        (m: any) => {
          m.handProtectionReviews[0].label = "head";
        },
        (m: any) => {
          m.version = 1;
        },
        (m: any) => {
          m.handProtectionReviews[0].polygon[1].x = 3;
        },
        (m: any) => {
          m.handProtectionReviews[0].polygon = [
            { x: 0, y: 3 },
            { x: 0.1, y: 3 },
            { x: 0, y: 3.1 },
          ];
        },
        (m: any) => {
          m.handProtectionReviews.push(m.handProtectionReviews[0]);
        },
        (m: any) => {
          m.handProtectionReviews[0].frameId = 8;
        },
        (m: any) => {
          m.sourceSha256 = "0".repeat(64);
        },
        (m: any) => {
          m.registrationSha256 = "0".repeat(64);
        },
        (m: any) => {
          m.slot = "shoes";
        },
      ]) {
        const files = unzipSync(reviewedSleeve(project, slot));
        const m = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
        mutate(m);
        files["manifest.json"] = strToU8(JSON.stringify(m));
        await expect(
          addWardrobeGarment(project, zipSync(files)),
        ).rejects.toThrow();
      }
      const files = unzipSync(reviewedSleeve(project, slot));
      for (const file of ["patches-0.png", "ownership-0.png"]) {
        const image = decodeSourceRgbaPng(files[file]);
        image.pixels.fill(255, 12, 16);
        files[file] = encodeSourceRgbaPng(image);
      }
      const dressed = selectWardrobeGarment(
        await addWardrobeGarment(project, zipSync(files)),
        slot,
        "reviewed-sleeve",
      );
      const renderer = await createWardrobeCompositor(dressed);
      expect(() => renderer.renderFrame(7)).toThrow(/nearHand/);
      renderer.dispose();
    },
  );

  it("rejects a differently profiled clothing PNG rather than silently reinterpreting its colors", async () => {
    const original = await fixture();
    const files = unzipSync(garment(original, "profiled-top"));
    const patch = decodeSourceRgbaPng(files["patches-0.png"]);
    const gamma = new Uint8Array(16),
      view = new DataView(gamma.buffer);
    view.setUint32(0, 4);
    gamma.set(strToU8("gAMA"), 4);
    view.setUint32(8, 45455);
    view.setUint32(12, crc32(gamma.subarray(4, 12)));
    patch.colorChunks = [gamma];
    files["patches-0.png"] = encodeSourceRgbaPng(patch);
    const project = selectWardrobeGarment(
      await addWardrobeGarment(original, zipSync(files)),
      "top",
      "profiled-top",
    );
    const renderer = await createWardrobeCompositor(project);
    expect(() => renderer.renderFrame(7)).toThrow(
      /different PNG color profile/,
    );
    renderer.dispose();
  });

  it("keeps distinct garment pages aligned through repeated source-page and clothing-page crossings", async () => {
    const original = await fixture();
    const files = unzipSync(garment(original, "multipage-top"));
    const manifest = JSON.parse(
      new TextDecoder().decode(files["manifest.json"]),
    ) as WardrobeGarmentManifest;
    const originalPatch = decodeSourceRgbaPng(files["patches-0.png"]);
    const originalMask = decodeSourceRgbaPng(files["ownership-0.png"]);
    manifest.pages = [0, 1].map((page) => ({
      file: `patches-${page}.png`,
      maskFile: `ownership-${page}.png`,
      width: 3,
      height: 2,
    }));
    manifest.frames = manifest.frames.map((frame, page) => ({
      ...frame,
      page,
      rect: { x: 0, y: 0, width: 3, height: 2 },
    }));
    for (const page of [0, 1]) {
      const patch = {
        width: 3,
        height: 2,
        pixels: originalPatch.pixels.slice(page * 24, (page + 1) * 24),
        colorChunks: [],
      };
      if (page === 1) patch.pixels.set([77, 88, 99, 155], 0);
      files[`patches-${page}.png`] = encodeSourceRgbaPng(patch);
      files[`ownership-${page}.png`] = encodeSourceRgbaPng({
        width: 3,
        height: 2,
        pixels: originalMask.pixels.slice(page * 24, (page + 1) * 24),
        colorChunks: [],
      });
    }
    files["manifest.json"] = strToU8(JSON.stringify(manifest));
    const project = selectWardrobeGarment(
      await addWardrobeGarment(original, zipSync(files)),
      "top",
      "multipage-top",
    );
    const renderer = await createWardrobeCompositor(project);
    for (let loop = 0; loop < 3; loop++) {
      expect(pixel(renderer.renderFrame(7), 1, 2)).toEqual([12, 67, 89, 180]);
      expect(pixel(renderer.renderFrame(29), 1, 2)).toEqual([77, 88, 99, 155]);
      expect(pixel(renderer.renderFrame(29), 2, 2)).toEqual([0, 0, 0, 0]);
    }
    renderer.dispose();
    const reopened = await createWardrobeCompositor(project);
    expect(pixel(reopened.renderFrame(29), 1, 2)).toEqual([77, 88, 99, 155]);
    reopened.dispose();
  });

  it("replaces only owned RGBA pixels, including transparent erasure, without altering source/body bytes", async () => {
    const original = await fixture();
    const project = selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original)),
      "top",
      "casual-top",
    );
    const compositor = await createWardrobeCompositor(project);
    const source = compositor.renderSourceFrame(7),
      dressed = compositor.renderFrame(7);
    expect(pixel(dressed, 1, 2)).toEqual([12, 67, 89, 180]);
    expect(pixel(dressed, 2, 2)).toEqual([0, 0, 0, 0]);
    expect(pixel(dressed, 1, 3)).toEqual([91, 37, 151, 255]);
    const changed = new Set([2 * 6 + 1, 2 * 6 + 2, 3 * 6 + 1]);
    for (let i = 0; i < 36; i++)
      if (!changed.has(i))
        expect(Array.from(dressed.pixels.subarray(i * 4, i * 4 + 4))).toEqual(
          Array.from(source.pixels.subarray(i * 4, i * 4 + 4)),
        );
    expect(pixel(dressed, 4, 4)).toEqual([217, 37, 9, 63]);
    expect(pixel(dressed, 5, 4)).toEqual([91, 76, 53, 0]);
    dressed.pixels.fill(0);
    expect(compositor.renderSourceFrame(7).pixels).toEqual(source.pixels);
    expect(pixel(compositor.renderFrame(7), 1, 2)).toEqual([12, 67, 89, 180]);
    expect(project.source).toEqual(original.source);
    compositor.dispose();
    expect(() => compositor.renderFrame(7)).toThrow(/disposed/);
  });

  it("composes shoes under cuffs, top over bottom, and full-body outfits over shoes", async () => {
    let project = await fixture();
    for (const [id, slot, color] of [
      ["shoe", "shoes", [10, 0, 0, 255]],
      ["bottom", "bottom", [20, 0, 0, 255]],
      ["top", "top", [30, 0, 0, 255]],
      ["dress", "fullBody", [40, 0, 0, 255]],
    ] as const)
      project = await addWardrobeGarment(
        project,
        garment(project, id, slot, [...color]),
      );
    project = selectWardrobeGarment(project, "shoes", "shoe");
    project = selectWardrobeGarment(project, "bottom", "bottom");
    let compositor = await createWardrobeCompositor(project);
    expect(pixel(compositor.renderFrame(7), 1, 2)[0]).toBe(20);
    compositor.dispose();
    project = selectWardrobeGarment(project, "top", "top");
    compositor = await createWardrobeCompositor(project);
    expect(pixel(compositor.renderFrame(7), 1, 2)[0]).toBe(30);
    compositor.dispose();
    project = selectWardrobeGarment(project, "fullBody", "dress");
    expect(project.document.selection).toEqual({
      shoes: "shoe",
      top: null,
      bottom: null,
      fullBody: "dress",
    });
    compositor = await createWardrobeCompositor(project);
    expect(pixel(compositor.renderFrame(7), 1, 2)[0]).toBe(40);
    compositor.dispose();
  });

  it("rejects protection violations in an unpreviewed frame during complete export", async () => {
    const original = await fixture();
    const project = selectWardrobeGarment(
      await addWardrobeGarment(
        original,
        garment(original, "bad-top", "top", [255, 0, 0, 255], 29),
      ),
      "top",
      "bad-top",
    );
    const compositor = await createWardrobeCompositor(project);
    expect(() => compositor.renderFrame(7)).not.toThrow();
    expect(() => compositor.renderFrame(29)).toThrow(
      /protected head.*frame 29/,
    );
    expect(() => compositor.renderFrame(999)).toThrow(/no registered/);
    await expect(validateWardrobeAppearance(compositor)).rejects.toThrow(
      /protected head.*frame 29/,
    );
    await expect(validateWardrobeAppearance(compositor)).rejects.toThrow(
      /protected head.*frame 29/,
    );
    compositor.dispose();
    await expect(exportWardrobeCharacterPack(project)).rejects.toThrow(
      /protected head.*frame 29/,
    );
  });

  it("validates every pose before acceptance and caches success only by immutable selected content", async () => {
    const original = await fixture();
    const project = selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original, "acceptance-top")),
      "top",
      "acceptance-top",
    );
    const compositor = await createWardrobeCompositor(project);
    const progress: number[] = [];
    expect(
      await validateWardrobeAppearance(compositor, {
        onProgress: (done) => progress.push(done),
      }),
    ).toEqual({ frames: 2, cacheHit: false });
    expect(progress).toEqual([0, 1, 2]);
    compositor.dispose();
    const again = await createWardrobeCompositor(project);
    expect(await validateWardrobeAppearance(again)).toEqual({
      frames: 2,
      cacheHit: true,
    });
    again.dispose();
    const changed = selectWardrobeGarment(
      await addWardrobeGarment(
        original,
        garment(original, "acceptance-top", "top", [88, 77, 66, 255]),
      ),
      "top",
      "acceptance-top",
    );
    const fresh = await createWardrobeCompositor(changed);
    const controller = new AbortController();
    await expect(
      validateWardrobeAppearance(fresh, {
        signal: controller.signal,
        onProgress: (done) => {
          if (done === 1) controller.abort();
        },
      }),
    ).rejects.toThrow(/cancelled/);
    expect(await validateWardrobeAppearance(fresh)).toEqual({
      frames: 2,
      cacheHit: false,
    });
    fresh.dispose();
  });

  it("writes identical wardrobe CharacterPack bytes in different host time zones", async () => {
    const original = await fixture();
    const project = selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original)),
      "top",
      "casual-top",
    );
    const timezone = process.env.TZ;
    try {
      const hashes: string[] = [];
      for (const tz of ["UTC", "Pacific/Auckland", "America/Los_Angeles"]) {
        process.env.TZ = tz;
        hashes.push(sha(await exportWardrobeCharacterPack(project)));
      }
      expect(new Set(hashes).size).toBe(1);
    } finally {
      if (timezone === undefined) delete process.env.TZ;
      else process.env.TZ = timezone;
    }
  });

  it.each([false, true])(
    "exports a deterministic standalone V2/V3 pack (multipage=%s), preserving motion and native pixels",
    async (multipage) => {
      const original = await fixture(multipage);
      const project = selectWardrobeGarment(
        await addWardrobeGarment(original, garment(original)),
        "top",
        "casual-top",
      );
      const progress: number[] = [];
      const bytes = await exportWardrobeCharacterPack(project, {
        onProgress: (value) => progress.push(value.completedPages),
      });
      expect(sha(await exportWardrobeCharacterPack(project))).toBe(sha(bytes));
      const pack = readPortableCharacterPackArchive(bytes);
      expect(pack.manifest.schemaVersion).toBe(multipage ? 3 : 2);
      expect(pack.manifest.animations).toEqual(
        original.archive.manifest.animations,
      );
      expect(pack.manifest.anchor).toEqual(original.archive.manifest.anchor);
      expect(pack.manifest.frames).toEqual(original.archive.manifest.frames);
      expect(pack.manifest.facing).toEqual({
        native: "right",
        right: "none",
        left: "mirror-x",
      });
      expect(pack.manifest.capabilities.editableAppearance).toBe(false);
      expect(pack.config.derivation.frames).toEqual(
        original.archive.config.derivation.frames,
      );
      expect(pack.config.sourceMetadata?.motionFlow).toEqual(
        original.archive.config.sourceMetadata?.motionFlow,
      );
      expect(pack.config.sourceMetadata?.wardrobe).toMatchObject({
        sourcePackSha256: project.document.sourceSha256,
        registrationSha256: project.document.registrationSha256,
        selection: project.document.selection,
      });
      const decoded = [pack.png, ...(pack.additionalPngs ?? [])].map((png) =>
        decodeSourceRgbaPng(png),
      );
      const compositor = await createWardrobeCompositor(project);
      for (const frame of pack.manifest.frames) {
        const expected = compositor.renderFrame(frame.id),
          page = decoded[frame.page ?? 0];
        for (let y = 0; y < frame.height; y++)
          expect(
            page.pixels.subarray(
              ((frame.y + y) * page.width + frame.x) * 4,
              ((frame.y + y) * page.width + frame.x + frame.width) * 4,
            ),
          ).toEqual(
            expected.pixels.subarray(
              y * frame.width * 4,
              (y + 1) * frame.width * 4,
            ),
          );
      }
      const oneFrame = decodeSourceRgbaPng(
        await exportWardrobeFramePng(project, 29),
      );
      expect(oneFrame.pixels).toEqual(compositor.renderFrame(29).pixels);
      compositor.dispose();
      const docs = unzipSync(bytes);
      const provenance = new TextDecoder().decode(docs["PROVENANCE.txt"]);
      expect(provenance).toContain("deterministic garment composites");
      expect(provenance).toContain("Authored test garment");
      expect(provenance).not.toContain("All PNG bytes are retained unchanged");
      expect(progress).toEqual(multipage ? [0, 1, 2] : [0, 1]);
    },
  );

  it("keeps original/null appearance geometry and byte-identical legacy export, including when a bank is loaded", async () => {
    const original = await fixture();
    const loaded = await withAppearance(original);
    const untouched = await createWardrobeCompositor(loaded);
    expect(untouched.manifest).toEqual(original.archive.manifest);
    expect(untouched.padding).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(await exportWardrobeCharacterPack(loaded)).toEqual(original.source);
    untouched.dispose();
    const dressed = selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original)),
      "top",
      "casual-top",
    );
    const oldExport = await exportWardrobeCharacterPack(dressed);
    const withBank = await withAppearance(dressed);
    expect(await exportWardrobeCharacterPack(withBank)).toEqual(oldExport);
    const selected = selectWardrobeAppearance(withBank, {
      hairId: "soft-crop",
      faceId: "gentle",
    });
    const cleared = selectWardrobeAppearance(selected, {
      hairId: null,
      faceId: null,
      hairColor: "copper",
    });
    expect(await exportWardrobeCharacterPack(cleared)).toEqual(oldExport);
  });

  it("exports padded head appearance and clothing from multiple source pages as standalone pixels with unchanged action identity", async () => {
    const original = await fixture();
    const dressed = selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original)),
      "top",
      "casual-top",
    );
    const project = selectWardrobeAppearance(await withAppearance(dressed), {
      hairId: "soft-crop",
      faceId: "gentle",
    });
    const compositor = await createWardrobeCompositor(project);
    expect(compositor.sourceManifest).toEqual(original.archive.manifest);
    expect(compositor.manifest.anchor).toEqual({
      ...original.archive.manifest.anchor,
      x: 4,
      y: 8,
    });
    expect(compositor.manifest.spritesheet).toMatchObject({
      frameWidth: 8,
      frameHeight: 8,
      columns: 2,
      rows: 1,
    });
    expect(await validateWardrobeAppearance(compositor)).toMatchObject({
      frames: 2,
    });
    const sourceRenderer = await createWardrobeCompositor(original);
    for (const id of [7, 29]) {
      const before = sourceRenderer.renderSourceFrame(id),
        comparison = compositor.renderSourceFrame(id),
        after = compositor.renderFrame(id);
      expect(pixel(after, 3, 1)).toEqual([200, 120, 50, 128]);
      expect(pixel(after, 3, 2)).toEqual(
        id === 7 ? [180, 130, 90, 255] : pixel(before, 2, 0),
      );
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 6; x++)
          expect(pixel(comparison, x + 1, y + 2)).toEqual(pixel(before, x, y));
      expect(pixel(after, 6, 6)).toEqual(pixel(before, 5, 4)); // Hidden RGB outside ownership retained.
      expect(pixel(after, 2, 2)).toEqual(pixel(before, 1, 0)); // Original soft-alpha face contour retained.
    }
    const bytes = await exportWardrobeCharacterPack(project);
    expect(await exportWardrobeCharacterPack(project)).toEqual(bytes);
    const pack = readPortableCharacterPackArchive(bytes);
    expect(pack.manifest.schemaVersion).toBe(2); // Two native pages repacked into one small output page.
    expect(pack.manifest.animations).toEqual(
      original.archive.manifest.animations,
    );
    expect(pack.config.derivation.frames).toEqual(
      original.archive.config.derivation.frames,
    );
    expect(pack.config.sourceMetadata?.appearance).toMatchObject({
      bankSha256: project.appearanceBank!.sha256,
      padding: compositor.padding,
      sourcePixelsRescaled: false,
      actionTimingUnchanged: true,
    });
    const sheet = decodeSourceRgbaPng(pack.png);
    for (const frame of pack.manifest.frames) {
      const expected = compositor.renderFrame(frame.id);
      for (let y = 0; y < frame.height; y++)
        for (let x = 0; x < frame.width; x++)
          expect(pixel(sheet, frame.x + x, frame.y + y)).toEqual(
            pixel(expected, x, y),
          );
    }
    const png = decodeSourceRgbaPng(await exportWardrobeFramePng(project, 29));
    expect(png).toEqual(compositor.renderFrame(29));
    compositor.dispose();
    sourceRenderer.dispose();
  });

  it("rejects invalid face alpha in an unpreviewed pose before accepting or exporting the look", async () => {
    const project = await withAppearance(await fixture());
    const files = unzipSync(project.appearanceBank!.bytes);
    const manifest = JSON.parse(
      new TextDecoder().decode(files["manifest.json"]),
    ) as AppearanceBankManifest;
    const face = manifest.styles.find((style) => style.id === "gentle")!
      .layers[0];
    // This crop is inside the legal face area, but the actual source pixel is
    // an antialiased contour. An opaque replacement must not thicken that face.
    face.frames[1] = {
      frameId: 29,
      mode: "paint",
      page: 0,
      rect: { x: 1, y: 0, width: 1, height: 1 },
      offset: { x: 1, y: 0 },
    };
    manifest.poses[1].facePolygon = [
      { x: 1, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 1 },
      { x: 1, y: 1 },
    ];
    files["manifest.json"] = strToU8(JSON.stringify(manifest));
    const invalid = selectWardrobeAppearance(
      await addWardrobeAppearanceBank(project, zipSync(files)),
      { faceId: "gentle" },
    );
    const compositor = await createWardrobeCompositor(invalid);
    expect(() => compositor.renderFrame(7)).not.toThrow();
    await expect(validateWardrobeAppearance(compositor)).rejects.toThrow(
      /retain original source alpha/,
    );
    await expect(exportWardrobeCharacterPack(invalid)).rejects.toThrow(
      /retain original source alpha/,
    );
    compositor.dispose();
  });

  it("returns exact original pack after clearing wardrobe and rejects tampered parsed/source bindings", async () => {
    const original = await fixture();
    const loaded = await addWardrobeGarment(original, garment(original));
    const selected = selectWardrobeGarment(loaded, "top", "casual-top");
    const reset = selectWardrobeGarment(selected, "top", null);
    expect(await exportWardrobeCharacterPack(reset)).toEqual(original.source);
    const forged = {
      ...selected,
      document: { ...selected.document, sourceSha256: "0".repeat(64) },
    };
    await expect(createWardrobeCompositor(forged)).rejects.toThrow(
      /source checksum/,
    );
    await expect(exportWardrobeCharacterPack(forged)).rejects.toThrow(
      /source checksum/,
    );
    const changedCache = structuredClone(selected);
    changedCache.archive.manifest.animations.run!.fps = 60;
    changedCache.items[0].manifest.frames[0].offset.y = 0;
    const restored = await createWardrobeCompositor(changedCache);
    expect(restored.manifest.animations.run!.fps).toBe(24);
    expect(() => restored.renderFrame(7)).not.toThrow();
    restored.dispose();
  });
});

it("does not bypass gameplay source validation when an undressed project could otherwise return its source bytes", async () => {
  const original = await fixture(false);
  await expect(
    exportWardrobeCharacterPack(original, {
      gameplayMotion: profiles[0].profile as GameplayMotion,
    }),
  ).rejects.toThrow(/reviewed source binding/);
  expect(await exportWardrobeCharacterPack(original)).toEqual(original.source);
});

describe("lossless wardrobe export budget retry", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([0, 1, 2])(
    "cancels after %i pages without publishing or changing a retry",
    async (cancelAfter) => {
      const project = await dressedFixture();
      const baseline = await exportWardrobeCharacterPack(project);
      const controller = new AbortController();
      const pages: number[] = [];
      await expect(
        exportWardrobeCharacterPack(project, {
          signal: controller.signal,
          onProgress: ({ completedPages }) => {
            pages.push(completedPages);
            if (completedPages === cancelAfter) controller.abort();
          },
        }),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(pages).toEqual(
        Array.from({ length: cancelAfter + 1 }, (_, i) => i),
      );
      expect(await exportWardrobeCharacterPack(project)).toEqual(baseline);
      await expect(
        exportWardrobeCharacterPack(project, { signal: controller.signal }),
      ).rejects.toMatchObject({ name: "AbortError" });
    },
  );

  it("cancels a lossless budget retry before another atlas is encoded", async () => {
    const project = await dressedFixture();
    vi.spyOn(sourcePng, "encodeSourceRgbaPngAsync").mockResolvedValue(
      new Uint8Array(BAKED_MAX_ARCHIVE_BYTES),
    );
    const optimized = vi.spyOn(sourcePng, "encodeSourceRgbaPngOptimizedAsync");
    const controller = new AbortController();
    await expect(
      exportWardrobeCharacterPack(project, {
        signal: controller.signal,
        onProgress: ({ phase }) => {
          if (phase === "compressing") controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(optimized).not.toHaveBeenCalled();
  });

  async function dressedFixture() {
    const original = await fixture();
    return selectWardrobeGarment(
      await addWardrobeGarment(original, garment(original)),
      "top",
      "casual-top",
    );
  }

  async function expectCompleteNativePack(
    bytes: Uint8Array,
    project: WardrobeProject,
  ) {
    expect(bytes.length).toBeLessThanOrEqual(BAKED_MAX_ARCHIVE_BYTES);
    const pack = readPortableCharacterPackArchive(bytes);
    expect(pack.manifest.frames).toEqual(project.archive.manifest.frames);
    expect(pack.manifest.anchor).toEqual(project.archive.manifest.anchor);
    expect(pack.manifest.animations).toEqual(
      project.archive.manifest.animations,
    );
    expect(pack.config.derivation.frames).toEqual(
      project.archive.config.derivation.frames,
    );
    const renderer = await createWardrobeCompositor(project);
    try {
      const pngs = [pack.png, ...(pack.additionalPngs ?? [])];
      expect(pngs).toHaveLength(2);
      // Includes transparent hidden RGB, soft alpha, and retained profiles.
      for (const [page, png] of pngs.entries())
        expect(decodeSourceRgbaPng(png)).toEqual(renderer.renderPage(page));
    } finally {
      renderer.dispose();
    }
    return pack;
  }

  it("keeps the default PNG bytes and never retries an already valid pack", async () => {
    const project = await dressedFixture();
    const optimized = vi.spyOn(sourcePng, "encodeSourceRgbaPngOptimizedAsync");
    const bytes = await exportWardrobeCharacterPack(project);
    const pack = await expectCompleteNativePack(bytes, project);
    const renderer = await createWardrobeCompositor(project);
    try {
      for (const [page, png] of [pack.png, ...pack.additionalPngs!].entries())
        expect(png).toEqual(encodeSourceRgbaPng(renderer.renderPage(page)));
    } finally {
      renderer.dispose();
    }
    expect(optimized).not.toHaveBeenCalled();
  });

  it.each(["png-total", "zip-overhead"] as const)(
    "retries %s overflow without changing RGBA, anchors, frames or timing",
    async (trigger) => {
      const project = await dressedFixture();
      // Simulate large encoded pages without allocating huge decoded atlases.
      // The successful retry uses the real optimized encoder and pack reader.
      const size =
        BAKED_MAX_ARCHIVE_BYTES / 2 + (trigger === "png-total" ? 1 : -256);
      vi.spyOn(sourcePng, "encodeSourceRgbaPngAsync").mockResolvedValue(
        new Uint8Array(size),
      );
      const optimized = vi.spyOn(
        sourcePng,
        "encodeSourceRgbaPngOptimizedAsync",
      );
      const progress: Array<{
        completedPages: number;
        totalPages: number;
        phase?: "compressing";
      }> = [];
      const bytes = await exportWardrobeCharacterPack(project, {
        onProgress: (value) => progress.push(value),
      });
      await expectCompleteNativePack(bytes, project);
      expect(optimized).toHaveBeenCalledTimes(2);
      expect(progress.filter((p) => p.phase === "compressing")).toEqual([
        { completedPages: 0, totalPages: 2, phase: "compressing" },
        { completedPages: 1, totalPages: 2, phase: "compressing" },
        { completedPages: 2, totalPages: 2, phase: "compressing" },
      ]);
    },
  );

  it("retains the smaller standard page when an optimized page is larger", async () => {
    const project = await dressedFixture();
    const originalEncoder = sourcePng.encodeSourceRgbaPngAsync;
    const standard = vi
      .spyOn(sourcePng, "encodeSourceRgbaPngAsync")
      .mockImplementationOnce(originalEncoder)
      .mockResolvedValue(new Uint8Array(BAKED_MAX_ARCHIVE_BYTES));
    const originalOptimized = sourcePng.encodeSourceRgbaPngOptimizedAsync;
    vi.spyOn(sourcePng, "encodeSourceRgbaPngOptimizedAsync")
      .mockResolvedValueOnce(new Uint8Array(1024))
      .mockImplementation(originalOptimized);
    const bytes = await exportWardrobeCharacterPack(project);
    const pack = await expectCompleteNativePack(bytes, project);
    expect(pack.png).toEqual(await standard.mock.results[0].value);
  });

  it.each(["png-total", "zip-overhead"] as const)(
    "rejects remaining %s overflow after one retry without returning a partial pack",
    async (trigger) => {
      const project = await dressedFixture();
      const size =
        BAKED_MAX_ARCHIVE_BYTES / 2 + (trigger === "png-total" ? 1 : -256);
      const tooLarge = new Uint8Array(size);
      vi.spyOn(sourcePng, "encodeSourceRgbaPngAsync").mockResolvedValue(
        tooLarge,
      );
      const optimized = vi
        .spyOn(sourcePng, "encodeSourceRgbaPngOptimizedAsync")
        .mockResolvedValue(tooLarge);
      await expect(exportWardrobeCharacterPack(project)).rejects.toThrow(
        trigger === "png-total"
          ? /PNG pages exceed the 64 MiB/
          : /exceeds the 64 MiB archive limit/,
      );
      expect(optimized).toHaveBeenCalledTimes(2);
    },
  );
});
