import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import collar from "../../artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json";
import finish from "../../artwork/wardrobe-finish/female/neckline-profiles-v2.json";
import {
  decodeSourceRgbaPng,
  encodeSourceRgbaPng,
  type RgbaPng,
} from "../core/baked-source";
import { readPortableCharacterPackArchive } from "../core/pack";
import {
  validateWardrobeGarmentManifest,
  type WardrobeGarmentManifest,
  type WardrobeProject,
  type WardrobeRegistration,
} from "./contract";
import {
  assertNecklinePermissionProfile,
  authoredCollarOcclusionAt,
  availableNecklinePermissionProfile,
  FEMALE_COLLAR_OCCLUSION_PERMISSION_PROFILE,
  FEMALE_COLLAR_OCCLUSION_PERMISSION_SHA256,
  FEMALE_NECKLINE_PERMISSION_PROFILE,
  FEMALE_NECKLINE_PERMISSION_SHA256,
  FINISH_NECKLINE_PERMISSION_SHA256,
  isCollarOcclusionProfile,
  necklinePermissionProfileSha256,
  prepareAuthoredCollarOcclusion,
  reviewedNecklineAt,
} from "./neckline-permissions";
import {
  prepareProtection,
  protectedAt,
  protectedClothingAt,
  type ProtectionSpan,
} from "./protection";
import {
  addWardrobeAppearanceBank,
  addWardrobeGarment,
  createWardrobeProject,
  exportWardrobeProject,
  importWardrobeProject,
  selectWardrobeAppearance,
  selectWardrobeGarment,
} from "./project";
import {
  createWardrobeCompositor,
  exportWardrobeCharacterPack,
} from "./compositor";
import { compatibleNecklineProfile } from "./mask-edit";

const read = (path: string) =>
  new Uint8Array(readFileSync(new URL("../../" + path, import.meta.url)));
const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const registrationBytes = read("docs/kling-wardrobe/registration/female.json");
const registration = JSON.parse(
  new TextDecoder().decode(registrationBytes),
) as WardrobeRegistration;
const inherited = finish.profiles.find(
  (profile) => profile.id === collar.inheritsClothProfile,
)!;
const first = collar.frames[0];
const sample = first.authoredOcclusionRuns[0];
const candidate = {
  version: 3,
  slot: "top",
  sourceSha256: collar.sourceSha256,
  registrationSha256: collar.registrationSha256,
  frameWidth: collar.frameWidth,
  frameHeight: collar.frameHeight,
  necklinePermissionProfile: collar.id,
} as WardrobeGarmentManifest;
const oldCandidate = {
  ...candidate,
  necklinePermissionProfile: inherited.id,
};

describe("explicit authored collar coverage", () => {
  it("pins the new design independently while preserving both old cloth reviews", () => {
    expect(
      sha(
        read(
          "artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json",
        ),
      ),
    ).toBe(FEMALE_COLLAR_OCCLUSION_PERMISSION_SHA256);
    expect(
      sha(read("artwork/kling-mask-workbench/female-neckline-cloth-v1.json")),
    ).toBe(FEMALE_NECKLINE_PERMISSION_SHA256);
    expect(
      sha(read("artwork/wardrobe-finish/female/neckline-profiles-v2.json")),
    ).toBe(FINISH_NECKLINE_PERMISSION_SHA256);
    expect(collar.id).toBe(FEMALE_COLLAR_OCCLUSION_PERMISSION_PROFILE);
    expect(necklinePermissionProfileSha256(collar.id)).toBe(
      FEMALE_COLLAR_OCCLUSION_PERMISSION_SHA256,
    );
    expect(isCollarOcclusionProfile(collar.id)).toBe(true);
    for (const id of [
      undefined,
      inherited.id,
      FEMALE_NECKLINE_PERMISSION_PROFILE,
      "unknown",
    ])
      expect(isCollarOcclusionProfile(id)).toBe(false);
  });

  it("requires an explicit choice and an exact source, registration, and size binding", () => {
    expect(sha(registrationBytes)).toBe(collar.registrationSha256);
    expect(
      assertNecklinePermissionProfile(
        collar.id,
        registration,
        sha(registrationBytes),
      ),
    ).toBe(collar.id);
    expect(
      availableNecklinePermissionProfile(registration, sha(registrationBytes)),
    ).toBe(FEMALE_NECKLINE_PERMISSION_PROFILE);
    for (const change of [
      { sourceSha256: "0".repeat(64) },
      { frameWidth: registration.frameWidth + 1 },
      { frameHeight: registration.frameHeight + 1 },
    ])
      expect(() =>
        assertNecklinePermissionProfile(
          collar.id,
          { ...registration, ...change },
          sha(registrationBytes),
        ),
      ).toThrow(/exact approved/);
    expect(() =>
      assertNecklinePermissionProfile(collar.id, registration, "0".repeat(64)),
    ).toThrow(/exact approved/);
    expect(() =>
      assertNecklinePermissionProfile(
        "unknown",
        registration,
        sha(registrationBytes),
      ),
    ).toThrow(/exact approved/);
  });

  it("inherits old cloth repairs without granting old garments the new neck coverage", () => {
    let newPixels = 0;
    let missing = 0;
    let leakedToOld = 0;
    for (const frame of collar.frames) {
      for (const run of frame.authoredOcclusionRuns) {
        for (let x = run.x0; x <= run.x1; x++) {
          if (
            !authoredCollarOcclusionAt(candidate, frame.frameId, x, run.y) ||
            !reviewedNecklineAt(candidate, frame.frameId, x, run.y)
          )
            missing++;
          if (!reviewedNecklineAt(oldCandidate, frame.frameId, x, run.y)) {
            newPixels++;
            if (
              reviewedNecklineAt(
                {
                  ...candidate,
                  necklinePermissionProfile: FEMALE_NECKLINE_PERMISSION_PROFILE,
                },
                frame.frameId,
                x,
                run.y,
              )
            )
              leakedToOld++;
          }
          if (authoredCollarOcclusionAt(oldCandidate, frame.frameId, x, run.y))
            leakedToOld++;
        }
      }
    }
    expect(newPixels).toBeGreaterThan(0);
    expect(missing).toBe(0);
    expect(leakedToOld).toBe(0);
    for (const frame of inherited.frames)
      for (const run of frame.runs)
        for (const x of [run.x0, run.x1])
          expect(reviewedNecklineAt(candidate, frame.frameId, x, run.y)).toBe(
            true,
          );
  });

  it.each([
    { version: 1 },
    { version: 2 },
    { slot: "bottom" },
    { slot: "shoes" },
    { sourceSha256: "0".repeat(64) },
    { registrationSha256: "0".repeat(64) },
    { frameWidth: collar.frameWidth + 1 },
    { frameHeight: collar.frameHeight + 1 },
    { necklinePermissionProfile: "unknown" },
    { necklinePermissionProfile: undefined },
  ])("does not release pixels for an incompatible garment: %j", (change) => {
    const item = { ...candidate, ...change } as WardrobeGarmentManifest;
    expect(
      authoredCollarOcclusionAt(item, first.frameId, sample.x0, sample.y),
    ).toBe(false);
    expect(reviewedNecklineAt(item, first.frameId, sample.x0, sample.y)).toBe(
      false,
    );
  });

  it("permits full-body clothing but never unreviewed frames, face pixels, or fractional coordinates", () => {
    expect(
      authoredCollarOcclusionAt(
        { ...candidate, slot: "fullBody" },
        first.frameId,
        sample.x0,
        sample.y,
      ),
    ).toBe(true);
    for (const [frameId, x, y] of [
      [-1, sample.x0, sample.y],
      [100000, sample.x0, sample.y],
      [first.frameId, 400, 400],
      [first.frameId, -1, sample.y],
      [first.frameId, sample.x0 + 0.5, sample.y],
      [first.frameId, sample.x0, sample.y + 0.5],
    ]) {
      expect(authoredCollarOcclusionAt(candidate, frameId, x, y)).toBe(false);
      expect(reviewedNecklineAt(candidate, frameId, x, y)).toBe(false);
    }
  });

  it("retains overlapping hands regardless of head/hand span ordering", () => {
    const spans: ProtectionSpan[] = [
      { left: sample.x0, right: sample.x1, label: "head" },
      { left: sample.x0, right: sample.x1, label: "nearHand" },
    ];
    for (const ordered of [spans, [...spans].reverse()])
      expect(
        protectedClothingAt(
          first.frameId,
          sample.x0,
          sample.y,
          ordered,
          candidate,
        ),
      ).toBe("nearHand");
    expect(
      protectedClothingAt(
        first.frameId,
        sample.x0,
        sample.y,
        [spans[0]],
        candidate,
      ),
    ).toBeUndefined();
  });

  it("exposes only immutable authored collar spans to the compositor cache", () => {
    for (const frame of collar.frames) {
      const lookup = prepareAuthoredCollarOcclusion(candidate, frame.frameId)!;
      expect(lookup).toBeTypeOf("function");
      for (const run of frame.authoredOcclusionRuns) {
        const spans = lookup(run.y)!;
        expect(spans).toContainEqual([run.x0, run.x1]);
        expect(Object.isFrozen(spans)).toBe(true);
        for (const span of spans) expect(Object.isFrozen(span)).toBe(true);
      }
      expect(lookup(-1)).toBeUndefined();
    }
    expect(
      prepareAuthoredCollarOcclusion(oldCandidate, first.frameId),
    ).toBeUndefined();
    expect(prepareAuthoredCollarOcclusion(candidate, -1)).toBeUndefined();
    const spans = prepareAuthoredCollarOcclusion(candidate, first.frameId)!(
      sample.y,
    )!;
    expect(Reflect.set(spans[0], 0, 0)).toBe(false);
    expect(spans[0][0]).toBe(sample.x0);
  });
});

describe("collar coverage through real source composition and portable export", () => {
  let base: WardrobeProject;
  let original: RgbaPng;
  let point: { frameId: number; x: number; y: number };
  const posedPixels = new Map<
    number,
    { x: number; y: number; original: RgbaPng }
  >();
  const color = [37, 84, 102, 255];

  beforeAll(async () => {
    base = await createWardrobeProject(
      read("docs/kling-motion/exports/female.character.zip"),
      registrationBytes,
    );
    const renderer = await createWardrobeCompositor(base);
    for (const frameId of [90, 102]) {
      const frame = collar.frames.find((entry) => entry.frameId === frameId)!;
      const image = renderer.renderFrame(frame.frameId);
      const protection = prepareProtection(
        registration.frames.find((f) => f.frameId === frame.frameId)!.protected,
      );
      findPixel: for (const run of frame.authoredOcclusionRuns) {
        for (let x = run.x0; x <= run.x1; x++) {
          if (
            image.pixels[(run.y * image.width + x) * 4 + 3] === 255 &&
            protectedAt(x, protection.get(run.y)) === "head" &&
            !reviewedNecklineAt(oldCandidate, frame.frameId, x, run.y)
          ) {
            posedPixels.set(frame.frameId, { x, y: run.y, original: image });
            break findPixel;
          }
        }
      }
    }
    expect(posedPixels.size).toBe(2);
    const pixel = posedPixels.get(90)!;
    point = { frameId: 90, x: pixel.x, y: pixel.y };
    original = pixel.original;
  }, 30000);

  function fixtureManifest(): WardrobeGarmentManifest {
    return {
      ...candidate,
      format: "gathria-sprite-garment",
      id: "collar-coverage-fixture",
      name: "Authored collar coverage fixture",
      characterId: registration.characterId,
      pages: [
        {
          file: "patches-0.png",
          maskFile: "ownership-0.png",
          width: 2,
          height: 1,
        },
      ],
      frames: registration.frames.map(({ frameId }) => ({
        frameId,
        page: 0,
        rect: {
          x: posedPixels.has(frameId) ? 1 : 0,
          y: 0,
          width: 1,
          height: 1,
        },
        offset: {
          x: posedPixels.get(frameId)?.x ?? 0,
          y: posedPixels.get(frameId)?.y ?? 0,
        },
      })),
      provenance:
        "One owned pixel in each reviewed difficult pose exercises the collar design against the unchanged female source.",
    };
  }

  function garmentBytes(
    manifest: WardrobeGarmentManifest,
    alpha = 255,
  ): Uint8Array {
    const patch: RgbaPng = {
      width: 2,
      height: 1,
      colorChunks: original.colorChunks,
      pixels: new Uint8Array([0, 0, 0, 0, ...color.slice(0, 3), alpha]),
    };
    const mask: RgbaPng = {
      ...patch,
      colorChunks: [],
      pixels: new Uint8Array([0, 0, 0, 0, 255, 255, 255, 255]),
    };
    return zipSync({
      "manifest.json": strToU8(JSON.stringify(manifest)),
      "patches-0.png": encodeSourceRgbaPng(patch),
      "ownership-0.png": encodeSourceRgbaPng(mask),
    });
  }

  async function projectWithAlpha(alpha: number): Promise<WardrobeProject> {
    const manifest = fixtureManifest();
    return selectWardrobeGarment(
      await addWardrobeGarment(base, garmentBytes(manifest, alpha)),
      "top",
      manifest.id,
    );
  }

  it("rejects the new profile on old versions or lower-body slots at the import boundary", () => {
    for (const change of [
      { version: 1 },
      { version: 2 },
      { slot: "bottom" },
      { slot: "shoes" },
    ])
      expect(() =>
        validateWardrobeGarmentManifest(
          { ...fixtureManifest(), ...change },
          registration,
          sha(registrationBytes),
        ),
      ).toThrow();
  });

  it.each([0, 128])(
    "rejects alpha %i rather than erasing or thinning source neck pixels",
    async (alpha) => {
      const renderer = await createWardrobeCompositor(
        await projectWithAlpha(alpha),
      );
      expect(() => renderer.renderFrame(point.frameId)).toThrow(
        /retain source alpha.*collar coverage/,
      );
    },
  );

  it("preserves collar coverage with real hair/expression through save/reopen and records its honest kind, purpose, and digest in export", async () => {
    const dressed = await projectWithAlpha(255);
    const nativeRenderer = await createWardrobeCompositor(dressed);
    for (const [frameId, pixel] of posedPixels) {
      const expected = new Uint8Array(pixel.original.pixels);
      expected.set(color, (pixel.y * pixel.original.width + pixel.x) * 4);
      expect(sha(nativeRenderer.renderFrame(frameId).pixels)).toBe(
        sha(expected),
      );
    }
    const project = selectWardrobeAppearance(
      await addWardrobeAppearanceBank(
        dressed,
        read("docs/kling-expression-refined/banks/female-base.zip"),
      ),
      { hairId: "soft-bob", faceId: "joyful-v2" },
    );
    expect(
      compatibleNecklineProfile(project, project.items[0].manifest.id),
    ).toBe(collar.id);
    const reopened = await importWardrobeProject(
      await exportWardrobeProject(project),
    );
    expect(reopened.items[0].manifest).toEqual(project.items[0].manifest);
    expect(reopened.items[0].sha256).toBe(project.items[0].sha256);
    expect(reopened.appearanceBank?.sha256).toBe(
      project.appearanceBank!.sha256,
    );
    expect(reopened.document).toEqual(project.document);
    expect(sha(reopened.source)).toBe(collar.sourceSha256);
    expect(sha(reopened.registrationBytes)).toBe(collar.registrationSha256);
    const renderer = await createWardrobeCompositor(reopened);
    const appearanceOnly = await createWardrobeCompositor(
      selectWardrobeGarment(reopened, "top", null),
    );
    for (const [frameId, pixel] of posedPixels) {
      const result = renderer.renderFrame(frameId);
      const expected = new Uint8Array(
        appearanceOnly.renderFrame(frameId).pixels,
      );
      expected.set(
        color,
        ((pixel.y + renderer.padding.top) * result.width +
          pixel.x +
          renderer.padding.left) *
          4,
      );
      expect(sha(result.pixels)).toBe(sha(expected));
    }

    const output = readPortableCharacterPackArchive(
      await exportWardrobeCharacterPack(reopened),
    );
    expect(output.manifest.frames).toEqual(renderer.manifest.frames);
    expect(output.manifest.anchor).toEqual(renderer.manifest.anchor);
    expect(output.manifest.animations).toEqual(
      base.archive.manifest.animations,
    );
    expect(output.config.sourceMetadata?.wardrobe).toMatchObject({
      sourcePackSha256: collar.sourceSha256,
      registrationSha256: collar.registrationSha256,
      items: [
        {
          id: project.items[0].manifest.id,
          sha256: project.items[0].sha256,
          garmentVersion: 3,
          necklinePermissionProfile: collar.id,
          necklinePermissionProfileSha256:
            FEMALE_COLLAR_OCCLUSION_PERMISSION_SHA256,
          necklinePermissionKind: "gathria-neckline-collar-occlusion",
          necklineReviewPurpose: "authored-collar-coverage",
        },
      ],
      frameGeometryAndTimingUnchanged: false, // Authored hair padding repacks the atlas.
    });
    expect(output.config.derivation.frames).toEqual(
      base.archive.config.derivation.frames,
    );
    expect(output.config.sourceMetadata?.appearance).toMatchObject({
      bankSha256: project.appearanceBank!.sha256,
      selection: { hairId: "soft-bob", faceId: "joyful-v2" },
      sourcePixelsRescaled: false,
      actionTimingUnchanged: true,
    });
    const pages = [output.png, ...(output.additionalPngs ?? [])];
    for (const [frameId, pixel] of posedPixels) {
      const frame = output.manifest.frames.find(
        (entry) => entry.id === frameId,
      )!;
      const page = decodeSourceRgbaPng(pages[frame.page ?? 0]);
      const offset =
        ((frame.y + pixel.y + renderer.padding.top) * page.width +
          frame.x +
          pixel.x +
          renderer.padding.left) *
        4;
      expect(Array.from(page.pixels.subarray(offset, offset + 4))).toEqual(
        color,
      );
    }
    expect(output.config.derivation.method).toMatch(/clothing design/);
    expect(output.config.derivation.method).toMatch(/lower-neck/);
    // The unchanged 47 MB real appearance bank is saved, reopened, and baked
    // across all 96 native frames; leave room for parallel CI workers.
  }, 180000);

  it("keeps an old garment export byte-identical when the new collar is only in the unselected inventory", async () => {
    const frame = inherited.frames[0];
    const run = frame.runs[0];
    const oldManifest = {
      ...fixtureManifest(),
      id: "old-cloth-fixture",
      necklinePermissionProfile: inherited.id,
      frames: registration.frames.map(({ frameId }) => ({
        frameId,
        page: 0,
        rect: {
          x: frameId === frame.frameId ? 1 : 0,
          y: 0,
          width: 1,
          height: 1,
        },
        offset:
          frameId === frame.frameId ? { x: run.x0, y: run.y } : { x: 0, y: 0 },
      })),
    };
    const selected = selectWardrobeGarment(
      await addWardrobeGarment(base, garmentBytes(oldManifest)),
      "top",
      oldManifest.id,
    );
    const withUnselectedCollar = await addWardrobeGarment(
      selected,
      garmentBytes(fixtureManifest()),
    );
    const before = await exportWardrobeCharacterPack(selected);
    const after = await exportWardrobeCharacterPack(withUnselectedCollar);
    expect(sha(after)).toBe(sha(before));
    const pack = readPortableCharacterPackArchive(after);
    expect(pack.config.sourceMetadata?.wardrobe).toMatchObject({
      items: [
        {
          id: oldManifest.id,
          necklinePermissionProfile: inherited.id,
          necklinePermissionProfileSha256: FINISH_NECKLINE_PERMISSION_SHA256,
        },
      ],
    });
    expect(JSON.stringify(pack.config.sourceMetadata?.wardrobe)).not.toContain(
      "necklinePermissionKind",
    );
    expect(JSON.stringify(pack.config.sourceMetadata?.wardrobe)).not.toContain(
      "authored-collar-coverage",
    );
    expect(pack.config.derivation.method).toContain(
      "Only reviewed cloth pixels accidentally enclosed",
    );
    expect(pack.config.derivation.method).not.toContain("New collar artwork");
  }, 90000);
});
