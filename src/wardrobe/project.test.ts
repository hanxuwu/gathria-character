import { appearanceFixture } from "../appearance/fixture.test-support";
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import { encodeSourceRgbaPng } from "../core/baked-source";
import { crc32, readBoundedArchive } from "../core/bounded-archive";
import type { SourcePreparationRequest } from "../core/source-preparation";
import { createBakedCharacterPack } from "../core/pack";
import { createWardrobeCompositor } from "./compositor";
import { exportClothingRecipeKit } from "./recipe-kit";
import type {
  BakedCharacterRecipe,
  CharacterPackV2Manifest,
} from "../core/types";
import {
  WARDROBE_ANCHORS,
  validateWardrobeDocument,
  validateWardrobeGarmentManifest,
  validateWardrobeRegistration,
  type WardrobeGarmentManifest,
  type WardrobeRegistration,
  type WardrobeSlot,
} from "./contract";
import {
  addWardrobeGarment,
  addWardrobeAppearanceBank,
  selectWardrobeAppearance,
  getWardrobeAppearanceSelection,
  createWardrobeProject,
  exportWardrobeProject,
  importWardrobeProject,
  readWardrobeGarment,
  selectWardrobeGarment,
  updateWardrobePreview,
  validateWardrobeProject,
} from "./project";

const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const json = (value: unknown) => strToU8(JSON.stringify(value));
const png = (width: number, height: number, pixels: Uint8Array) =>
  encodeSourceRgbaPng({ width, height, pixels, colorChunks: [] });
const zipTime = new Date("2020-01-01T00:00:00.000Z");

function withAnimationControl(image: Uint8Array) {
  // A well-formed ancillary APNG chunk passes the preview's RGBA header check;
  // persistence must still reject it, even after the archive has been cached.
  const chunk = new Uint8Array(20),
    view = new DataView(chunk.buffer);
  view.setUint32(0, 8);
  chunk.set(strToU8("acTL"), 4);
  view.setUint32(8, 1);
  view.setUint32(16, crc32(chunk.subarray(4, 16)));
  const output = new Uint8Array(image.length + chunk.length);
  output.set(image.subarray(0, 33));
  output.set(chunk, 33);
  output.set(image.subarray(33), 33 + chunk.length);
  return output;
}

async function fixture(sourceEdition = 0) {
  const manifest: CharacterPackV2Manifest = {
    schemaVersion: 2,
    format: "gathria-character-pack",
    name: "Native wardrobe fixture",
    generator: "source-fixture",
    spritesheet: {
      file: "spritesheet.png",
      width: 16,
      height: 8,
      frameWidth: 8,
      frameHeight: 8,
      columns: 2,
      rows: 1,
    },
    frames: [
      { id: 7, x: 0, y: 0, width: 8, height: 8 },
      { id: 19, x: 8, y: 0, width: 8, height: 8 },
    ],
    animations: {
      idle: { frames: [7], fps: 1, loop: true },
      walk: { frames: [19, 7, 19], fps: 24, loop: true },
      run: { frames: [7, 19], fps: 24, loop: true },
      jump: { frames: [19, 7], fps: 24, loop: false },
      celebrate: { frames: [7, 19], fps: 12, loop: true },
    },
    anchor: { x: 4, y: 7, units: "pixels", origin: "top-left" },
    facing: { native: "right", right: "none", left: "mirror-x" },
    scale: { pixelArt: false, integerOnly: false, recommended: 1 },
    capabilities: { renderMode: "baked", editableAppearance: false },
    configuration: "character.json",
  };
  const config: BakedCharacterRecipe = {
    format: "gathria-baked-character",
    schemaVersion: 1,
    name: manifest.name,
    characterId: "wardrobe-source-fixture",
    source: {
      kind: "video-extraction",
      name: "fixture.mp4",
      sha256: "a".repeat(64),
    },
    provenance: "Small native source fixture; no generated pose changes.",
    derivation: {
      method: "Source video frames retained.",
      frames: [
        { frameId: 7, sourceFrame: 336, timeSeconds: 14 },
        { frameId: 19, sourceFrame: 348, timeSeconds: 14.5 },
      ],
    },
  };
  const pixels = new Uint8Array(16 * 8 * 4);
  for (let i = 0; i < pixels.length; i += 4)
    pixels.set([60 + (i % 40), 80 + sourceEdition, 100, 255], i);
  const source = new Uint8Array(
    await (
      await createBakedCharacterPack(
        config,
        manifest,
        new Blob([png(16, 8, pixels)], { type: "image/png" }),
      )
    ).arrayBuffer(),
  );
  const registration: WardrobeRegistration = {
    format: "gathria-wardrobe-registration",
    version: 1,
    sourceSha256: sha(source),
    characterId: config.characterId,
    frameWidth: 8,
    frameHeight: 8,
    anchor: { x: 4, y: 7 },
    frames: config.derivation.frames.map((f) => ({
      frameId: f.frameId,
      sourceFrame: f.sourceFrame,
      points: Object.fromEntries(
        WARDROBE_ANCHORS.map((name) => [
          name,
          {
            x: 4,
            y: 4,
            visibility: name.startsWith("far") ? "occluded" : "visible",
            confidence: 0.5,
            method: "Fixture placement; hidden joints inferred.",
          },
        ]),
      ) as WardrobeRegistration["frames"][number]["points"],
      protected: [
        {
          label: "head",
          polygon: [
            { x: 2, y: 0 },
            { x: 6, y: 0 },
            { x: 6, y: 2 },
            { x: 2, y: 2 },
          ],
        },
      ],
    })),
  };
  return { source, registration, registrationBytes: json(registration) };
}
function garment(
  registration: WardrobeRegistration,
  registrationBytes: Uint8Array,
  slot: WardrobeSlot = "top",
  id = `${slot}-fixture`,
) {
  const manifest: WardrobeGarmentManifest = {
    format: "gathria-sprite-garment",
    version: 1,
    id,
    name: `${slot} fixture`,
    slot,
    sourceSha256: registration.sourceSha256,
    registrationSha256: sha(registrationBytes),
    characterId: registration.characterId,
    frameWidth: 8,
    frameHeight: 8,
    pages: [
      {
        file: "patches-0.png",
        maskFile: "ownership-0.png",
        width: 4,
        height: 2,
      },
    ],
    frames: registration.frames.map((f, i) => ({
      frameId: f.frameId,
      page: 0,
      rect: { x: i * 2, y: 0, width: 2, height: 2 },
      offset: { x: 2, y: 3 },
    })),
    provenance:
      "Authored fixture patches; transparent owned pixels intentionally remove old clothing.",
  };
  const pixels = new Uint8Array(4 * 2 * 4),
    ownership = new Uint8Array(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels.set([180, 50, 100, 255], i);
    ownership.set([255, 255, 255, 255], i);
  }
  pixels.fill(0, 0, 4); // Owned transparent replacement is allowed.
  pixels.fill(0, 4, 8);
  ownership.fill(0, 4, 8); // Unowned pixel is transparent.
  const files = {
    "manifest.json": json(manifest),
    "patches-0.png": png(4, 2, pixels),
    "ownership-0.png": png(4, 2, ownership),
  };
  return {
    manifest,
    files,
    pixels,
    ownership,
    bytes: zipSync(files, { mtime: zipTime }),
  };
}

describe("source-bound wardrobe registration and assets", () => {
  it("keeps editions with shared character and garment IDs independent across ZIP reopen", async () => {
    const first = await fixture(),
      second = await fixture(1);
    const firstGarment = garment(first.registration, first.registrationBytes);
    const secondGarment = garment(
      second.registration,
      second.registrationBytes,
    );
    const original = await createWardrobeProject(
      first.source,
      first.registrationBytes,
      [firstGarment.bytes],
    );
    const saved = await exportWardrobeProject(original);
    const current = await createWardrobeProject(
      second.source,
      second.registrationBytes,
      [secondGarment.bytes],
    );
    const reopened = await importWardrobeProject(saved);
    expect(current.archive.config.characterId).toBe(
      reopened.archive.config.characterId,
    );
    expect(current.items[0].manifest.id).toBe(reopened.items[0].manifest.id);
    expect(current.document.sourceSha256).not.toBe(
      reopened.document.sourceSha256,
    );
    expect(current.document.registrationSha256).not.toBe(
      reopened.document.registrationSha256,
    );
    expect(sha(reopened.source)).toBe(sha(first.source));
    expect(reopened.items[0].sha256).toBe(sha(firstGarment.bytes));
    expect(reopened.archive.png).toEqual(original.archive.png);
    expect(reopened.archive.png).not.toEqual(current.archive.png);
    const oldRenderer = await createWardrobeCompositor(reopened);
    const newRenderer = await createWardrobeCompositor(current);
    try {
      const oldPixels = oldRenderer.renderFrame(7).pixels;
      expect(newRenderer.renderFrame(7).pixels).not.toEqual(oldPixels);
      expect(oldRenderer.renderFrame(7).pixels).toEqual(oldPixels);
    } finally {
      oldRenderer.dispose();
      newRenderer.dispose();
    }
    await expect(
      addWardrobeGarment(reopened, secondGarment.bytes),
    ).rejects.toThrow(/source|registration/i);
    await expect(
      addWardrobeGarment(current, firstGarment.bytes),
    ).rejects.toThrow(/source|registration/i);
    const mismatchedRegistration = {
      ...secondGarment.files,
      "manifest.json": json({
        ...secondGarment.manifest,
        sourceSha256: reopened.document.sourceSha256,
      }),
    };
    await expect(
      addWardrobeGarment(
        reopened,
        zipSync(mismatchedRegistration, { mtime: zipTime }),
      ),
    ).rejects.toThrow(/registration/i);
  });

  it("exports only worn clothing with its exact source-bound authoring inputs", async () => {
    const f = await fixture();
    const asset = garment(f.registration, f.registrationBytes);
    const p = await createWardrobeProject(f.source, f.registrationBytes, [
      asset.bytes,
    ]);
    await expect(exportClothingRecipeKit(p, asset.manifest.id)).rejects.toThrow(
      /currently worn/,
    );
    const selected = await selectWardrobeGarment(p, "top", asset.manifest.id);
    const files = unzipSync(
      await exportClothingRecipeKit(selected, asset.manifest.id),
    );
    const recipe = JSON.parse(new TextDecoder().decode(files["recipe.json"]));
    expect(recipe).toMatchObject({
      format: "gathria-garment-recipe",
      version: 1,
      category: "shirt",
      base: { sha256: sha(asset.bytes) },
      output: { id: "top-fixture-variant-v1" },
      poseOverrides: [],
    });
    expect(files["base.garment.zip"]).toEqual(asset.bytes);
    expect(files["registration.json"]).toEqual(f.registrationBytes);
    expect(new TextDecoder().decode(files["README.md"])).toContain(
      "not a CharacterPack",
    );
    const damaged = {
      ...selected,
      items: selected.items.map((item) => ({
        ...item,
        bytes: new Uint8Array([1, 2, 3]),
      })),
    };
    await expect(
      exportClothingRecipeKit(damaged, asset.manifest.id),
    ).rejects.toThrow();
  });
  it("retains video frame identity, source attachment, and honest inferred landmarks", async () => {
    const f = await fixture(),
      p = await createWardrobeProject(f.source, f.registrationBytes);
    expect(p.source).toEqual(f.source);
    expect(p.registration.frames.map((f) => f.sourceFrame)).toEqual([336, 348]);
    expect(p.registration.frames[0].points.farKnee).toMatchObject({
      visibility: "occluded",
      confidence: 0.5,
    });
    expect(p.registration.anchor).toEqual({ x: 4, y: 7 });
    const changed = structuredClone(f.registration);
    changed.frames[0].sourceFrame = 7;
    expect(() =>
      validateWardrobeRegistration(changed, p.archive, sha(f.source)),
    ).toThrow(/sourceFrame/);
    changed.frames[0].sourceFrame = 336;
    changed.anchor.y = 6;
    expect(() =>
      validateWardrobeRegistration(changed, p.archive, sha(f.source)),
    ).toThrow(/anchor/);
  });
  it("requires every source frame, all anchors and a meaningful head-protection polygon", async () => {
    const f = await fixture(),
      p = await createWardrobeProject(f.source, f.registrationBytes);
    const validate = (r: unknown) =>
      validateWardrobeRegistration(r, p.archive, sha(f.source));
    expect(() =>
      validate({
        ...f.registration,
        frames: [f.registration.frames[0], f.registration.frames[0]],
      }),
    ).toThrow(/exactly once/);
    const missing = structuredClone(f.registration) as unknown as {
      frames: Array<{ points: Record<string, unknown> }>;
    };
    delete missing.frames[0].points.neck;
    expect(() => validate(missing)).toThrow(/neck/);
    const noHead = structuredClone(f.registration);
    noHead.frames[0].protected[0].label = "nearHand";
    expect(() => validate(noHead)).toThrow(/protect its head/);
    const degenerate = structuredClone(f.registration);
    degenerate.frames[0].protected[0].polygon = [
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(() => validate(degenerate)).toThrow(/nonzero area/);
  });
  it("accepts cropped replacement art and transparent removal without permitting missing poses or cross-source clothes", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes);
    const item = await readWardrobeGarment(
      g.bytes,
      f.registration,
      sha(f.registrationBytes),
    );
    expect(item.manifest.frames[1].frameId).toBe(19);
    expect(item.pages[0].patch).toEqual(g.files["patches-0.png"]);
    const validate = (m: unknown) =>
      validateWardrobeGarmentManifest(
        m,
        f.registration,
        sha(f.registrationBytes),
      );
    expect(() =>
      validate({ ...g.manifest, frames: [g.manifest.frames[0]] }),
    ).toThrow(/frames/);
    expect(() =>
      validate({ ...g.manifest, sourceSha256: "f".repeat(64) }),
    ).toThrow(/source checksum/);
    expect(() =>
      validate({ ...g.manifest, registrationSha256: "f".repeat(64) }),
    ).toThrow(/registration checksum/);
    const broken = structuredClone(g.manifest);
    broken.frames[0].offset.x = 7;
    expect(() => validate(broken)).toThrow(/native source frame/);
    broken.frames[0].offset.x = 0.5;
    expect(() => validate(broken)).toThrow(/integer/);
    const huge = structuredClone(g.manifest);
    huge.pages[0].width = huge.pages[0].height = 8192;
    expect(() => validate(huge)).toThrow(/pixel budget/);
  });
  it("decodes assets and rejects partial ownership, unowned art and damaged PNG data", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes);
    const read = (files: Record<string, Uint8Array>) =>
      readWardrobeGarment(
        zipSync(files),
        f.registration,
        sha(f.registrationBytes),
      );
    const partial = new Uint8Array(g.ownership);
    partial[3] = 128;
    await expect(
      read({ ...g.files, "ownership-0.png": png(4, 2, partial) }),
    ).rejects.toThrow(/binary/);
    const escaped = new Uint8Array(g.pixels);
    escaped[7] = 255;
    await expect(
      read({ ...g.files, "patches-0.png": png(4, 2, escaped) }),
    ).rejects.toThrow(/outside its declared ownership/);
    const broken = new Uint8Array(g.files["patches-0.png"]);
    broken[broken.length - 1] ^= 1;
    await expect(read({ ...g.files, "patches-0.png": broken })).rejects.toThrow(
      /checksum/,
    );
    await expect(
      read({ ...g.files, "unreviewed.png": g.files["patches-0.png"] }),
    ).rejects.toThrow(/Unexpected ZIP path/);
  });
  it.each([0, 6] as const)(
    "isolates cached garments from caller-owned ZIP, page and manifest mutations at compression level %i",
    async (level) => {
      const f = await fixture(),
        original = garment(f.registration, f.registrationBytes),
        g = {
          ...original,
          bytes: zipSync(original.files, { level, mtime: zipTime }),
        },
        input = new Uint8Array(g.bytes),
        read = (bytes: Uint8Array) =>
          readWardrobeGarment(bytes, f.registration, sha(f.registrationBytes));
      const first = await read(input);
      input.fill(0);
      expect(first.bytes).toEqual(g.bytes);
      first.bytes.fill(0);
      first.pages[0].patch.fill(0);
      first.pages[0].ownership.fill(0);
      first.manifest.frames[0].offset.y = 7;

      const restored = await read(new Uint8Array(g.bytes));
      expect(restored.bytes).toEqual(g.bytes);
      expect(restored.sha256).toBe(sha(g.bytes));
      expect(restored.manifest).toEqual(g.manifest);
      expect(restored.pages[0]).toEqual({
        patch: g.files["patches-0.png"],
        ownership: g.files["ownership-0.png"],
      });
      await expect(read(first.bytes)).rejects.toThrow();

      // A new archive retaining the same item ID must not inherit the old pixels.
      const changedPixels = new Uint8Array(g.pixels);
      changedPixels[8] = 25;
      const changedPatch = png(4, 2, changedPixels),
        changed = await read(
          zipSync({ ...g.files, "patches-0.png": changedPatch }),
        );
      expect(changed.manifest.id).toBe(restored.manifest.id);
      expect(changed.sha256).not.toBe(restored.sha256);
      expect(changed.pages[0].patch).toEqual(changedPatch);
      expect((await read(g.bytes)).pages[0].patch).toEqual(
        g.files["patches-0.png"],
      );
    },
  );
  it.each(["partial ownership", "unowned artwork", "APNG"] as const)(
    "does not promote a header-only %s preview to strict import or persistence validation",
    async (kind) => {
      const f = await fixture(),
        g = garment(f.registration, f.registrationBytes),
        files = { ...g.files };
      if (kind === "partial ownership") {
        const ownership = new Uint8Array(g.ownership);
        ownership[3] = 128;
        files["ownership-0.png"] = png(4, 2, ownership);
      } else if (kind === "unowned artwork") {
        const pixels = new Uint8Array(g.pixels);
        pixels[7] = 255;
        files["patches-0.png"] = png(4, 2, pixels);
      } else {
        files["patches-0.png"] = withAnimationControl(files["patches-0.png"]);
      }
      const bytes = zipSync(files),
        item = await readWardrobeGarment(
          bytes,
          f.registration,
          sha(f.registrationBytes),
          { decodeGarments: false },
        ),
        message =
          kind === "partial ownership"
            ? /binary/
            : kind === "unowned artwork"
              ? /outside its declared ownership/
              : /APNG/;
      expect(item.bytes).toEqual(bytes);
      const project = await createWardrobeProject(
        f.source,
        f.registrationBytes,
      );
      project.items = [item];
      project.document.items = [{ id: item.manifest.id, sha256: item.sha256 }];
      if (kind === "APNG") {
        // The synchronous preview decoder can read the static image pixels of
        // this ancillary-chunk fixture. Its warmed RGBA cache is not evidence
        // that strict static-PNG validation has succeeded.
        const renderer = await createWardrobeCompositor(
          selectWardrobeGarment(project, "top", item.manifest.id),
        );
        try {
          expect(renderer.renderFrame(7).pixels).toHaveLength(8 * 8 * 4);
        } finally {
          renderer.dispose();
        }
      }
      for (let attempt = 0; attempt < 2; attempt++)
        await expect(
          readWardrobeGarment(bytes, f.registration, sha(f.registrationBytes)),
        ).rejects.toThrow(message);
      await expect(exportWardrobeProject(project)).rejects.toThrow(message);
    },
  );
  it("rechecks current registration and character binding after a garment is cached", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes);
    await readWardrobeGarment(
      g.bytes,
      f.registration,
      sha(f.registrationBytes),
    );
    const newRegistration = structuredClone(f.registration);
    newRegistration.frames[0].points.neck.y = 3;
    await expect(
      readWardrobeGarment(g.bytes, newRegistration, sha(json(newRegistration))),
    ).rejects.toThrow(/registration checksum/);

    // Even a caller retaining the old checksum cannot reuse a manifest that is
    // bound to a different character in the supplied registration object.
    newRegistration.characterId = "another-character";
    await expect(
      readWardrobeGarment(g.bytes, newRegistration, sha(f.registrationBytes)),
    ).rejects.toThrow(/characterId/);
    expect(
      (
        await readWardrobeGarment(
          g.bytes,
          f.registration,
          sha(f.registrationBytes),
        )
      ).manifest,
    ).toEqual(g.manifest);
  });
});

describe("self-contained wardrobe projects", () => {
  it("cancels saving before and during validation without altering the accepted project", async () => {
    const f = await fixture();
    const project = await createWardrobeProject(f.source, f.registrationBytes);
    const baseline = await exportWardrobeProject(project);
    const controller = new AbortController();
    const pending = exportWardrobeProject(project, {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    await expect(
      exportWardrobeProject(project, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(await exportWardrobeProject(project)).toEqual(baseline);
  });

  it("opens the saved envelope in a cancellable worker with the same strict archive policy", async () => {
    const f = await fixture();
    const project = await createWardrobeProject(f.source, f.registrationBytes);
    const baseline = await exportWardrobeProject(project);
    let pendingWorker = false;
    const requests: SourcePreparationRequest[] = [];
    const terminate = vi.fn();
    class EnvelopeWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror = null;
      onmessageerror = null;
      terminate = terminate;
      postMessage(request: SourcePreparationRequest, transfer: Transferable[]) {
        const copied = structuredClone(request, { transfer });
        requests.push(copied);
        if (pendingWorker) return;
        queueMicrotask(() => {
          if (copied.kind !== "bounded-archive")
            throw Error("Unexpected worker operation");
          try {
            this.onmessage?.({
              data: {
                kind: copied.kind,
                ok: true,
                value: readBoundedArchive(copied.bytes, copied.policy),
              },
            });
          } catch (error) {
            this.onmessage?.({
              data: { kind: copied.kind, ok: false, message: String(error) },
            });
          }
        });
      }
    }
    vi.stubGlobal("Worker", EnvelopeWorker);
    try {
      const imported = await importWardrobeProject(baseline);
      expect(imported.document).toEqual(project.document);
      expect(imported.source).toEqual(project.source);
      expect(requests[0]).toMatchObject({
        kind: "bounded-archive",
        policy: {
          label: "Wardrobe project",
          required: [
            "document.json",
            "source.character.zip",
            "registration.json",
          ],
        },
      });
      const invalid = zipSync({
        ...unzipSync(baseline),
        "unexpected.txt": strToU8("extra"),
      });
      await expect(importWardrobeProject(invalid)).rejects.toThrow(
        /Unexpected ZIP path/,
      );
      pendingWorker = true;
      const controller = new AbortController();
      const pending = importWardrobeProject(baseline, {
        signal: controller.signal,
      });
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      expect(terminate).toHaveBeenCalledTimes(3);
      expect(await exportWardrobeProject(project)).toEqual(baseline);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("saves deterministically, embeds the exact source, and restores selection and one-shot preview offline", async () => {
    const f = await fixture(),
      shirt = garment(f.registration, f.registrationBytes),
      shoes = garment(f.registration, f.registrationBytes, "shoes");
    let project = await createWardrobeProject(f.source, f.registrationBytes, [
      shirt.bytes,
      shoes.bytes,
    ]);
    project = selectWardrobeGarment(project, "top", shirt.manifest.id);
    project = updateWardrobePreview(project, {
      action: "jump",
      facing: "left",
    });
    const a = await exportWardrobeProject(project),
      b = await exportWardrobeProject(project);
    expect(a).toEqual(b);
    const previousZone = process.env.TZ;
    try {
      process.env.TZ = "Pacific/Auckland";
      expect(await exportWardrobeProject(project)).toEqual(a);
      process.env.TZ = "America/Los_Angeles";
      expect(await exportWardrobeProject(project)).toEqual(a);
    } finally {
      if (previousZone === undefined) delete process.env.TZ;
      else process.env.TZ = previousZone;
    }
    const files = unzipSync(a);
    expect(files["source.character.zip"]).toEqual(f.source);
    expect(files["registration.json"]).toEqual(f.registrationBytes);
    const restored = await importWardrobeProject(a);
    expect(restored.document).toEqual(project.document);
    expect(restored.archive.manifest.animations.jump!.loop).toBe(false);
    expect(restored.archive.manifest.animations.walk.frames).toEqual([
      19, 7, 19,
    ]);
    expect(await exportWardrobeProject(restored)).toEqual(a);
  });
  it("retains the exact source-action position with repeated drawing IDs and clears it on action changes", async () => {
    const f = await fixture();
    const top = garment(f.registration, f.registrationBytes);
    const bottom = garment(f.registration, f.registrationBytes, "bottom");
    let project = await createWardrobeProject(f.source, f.registrationBytes, [
      top.bytes,
      bottom.bytes,
    ]);
    project = selectWardrobeGarment(project, "top", top.manifest.id);
    project = selectWardrobeGarment(project, "bottom", bottom.manifest.id);
    project = updateWardrobePreview(project, {
      action: "walk",
      facing: "left",
      position: 2,
    });
    expect(project.archive.manifest.animations.walk.frames).toEqual([
      19, 7, 19,
    ]);
    const bytes = await exportWardrobeProject(project);
    const reopened = await importWardrobeProject(bytes);
    expect(reopened.document.preview).toEqual({
      action: "walk",
      facing: "left",
      position: 2,
    });
    expect(reopened.document.selection).toEqual(project.document.selection);
    expect(reopened.source).toEqual(f.source);
    expect(await exportWardrobeProject(reopened)).toEqual(bytes);
    const changed = updateWardrobePreview(reopened, {
      action: "idle",
      facing: "left",
    });
    expect(changed.document.preview).toEqual({
      action: "idle",
      facing: "left",
    });
    const legacyBytes = await exportWardrobeProject(changed);
    const legacy = await importWardrobeProject(legacyBytes);
    expect(legacy.document.preview).not.toHaveProperty("position");
    expect(await exportWardrobeProject(legacy)).toEqual(legacyBytes);
  });
  it("rejects invalid source-action positions and ambiguous controller checkpoints on import", async () => {
    const f = await fixture();
    const project = await createWardrobeProject(
      f.source,
      f.registrationBytes,
      [],
    );
    const files = unzipSync(await exportWardrobeProject(project));
    for (const position of [-1, 0.5, 3, "2", null]) {
      const preview = { action: "walk", facing: "left", position };
      await expect(
        importWardrobeProject(
          zipSync({
            ...files,
            "document.json": json({ ...project.document, preview }),
          }),
        ),
      ).rejects.toThrow(/Preview position/);
    }
    expect(() =>
      validateWardrobeDocument(
        {
          ...project.document,
          preview: {
            action: "walk",
            facing: "left",
            position: 1,
            playback: {},
          },
        },
        project,
      ),
    ).toThrow(/without a playback checkpoint/);
  });
  it("resolves dress versus separates explicitly and rejects incompatible slots", async () => {
    const f = await fixture(),
      top = garment(f.registration, f.registrationBytes),
      dress = garment(f.registration, f.registrationBytes, "fullBody"),
      bottom = garment(f.registration, f.registrationBytes, "bottom");
    const original = await createWardrobeProject(
      f.source,
      f.registrationBytes,
      [top.bytes, dress.bytes, bottom.bytes],
    );
    let p = selectWardrobeGarment(original, "top", top.manifest.id);
    p = selectWardrobeGarment(p, "bottom", bottom.manifest.id);
    p = selectWardrobeGarment(p, "fullBody", dress.manifest.id);
    expect(p.document.selection).toEqual({
      top: null,
      bottom: null,
      fullBody: dress.manifest.id,
      shoes: null,
    });
    expect(original.document.selection.top).toBeNull();
    expect(
      selectWardrobeGarment(p, "top", top.manifest.id).document.selection
        .fullBody,
    ).toBeNull();
    expect(() => selectWardrobeGarment(p, "shoes", top.manifest.id)).toThrow(
      /compatible/,
    );
    expect(() =>
      validateWardrobeDocument(
        {
          ...p.document,
          selection: { ...p.document.selection, top: top.manifest.id },
        },
        p,
      ),
    ).toThrow(/full-body/);
    expect(() =>
      updateWardrobePreview(p, { action: "fly" as "run", facing: "right" }),
    ).toThrow(/unavailable/);
  });
  it("imports transactionally and rejects source, registration or item hash mismatch", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes),
      original = await createWardrobeProject(f.source, f.registrationBytes, [
        g.bytes,
      ]);
    const zip = await exportWardrobeProject(original),
      files = unzipSync(zip);
    const doc = JSON.parse(new TextDecoder().decode(files["document.json"]));
    for (const key of ["sourceSha256", "registrationSha256"] as const) {
      await expect(
        importWardrobeProject(
          zipSync({
            ...files,
            "document.json": json({ ...doc, [key]: "f".repeat(64) }),
          }),
        ),
      ).rejects.toThrow(/checksum/);
    }
    const wrongItem = structuredClone(doc);
    wrongItem.items[0].sha256 = "f".repeat(64);
    await expect(
      importWardrobeProject(
        zipSync({ ...files, "document.json": json(wrongItem) }),
      ),
    ).rejects.toThrow(/garment checksum/);
    await expect(
      importWardrobeProject(
        zipSync({ ...files, "https://other.example/garment.zip": g.bytes }),
      ),
    ).rejects.toThrow(/Unexpected ZIP path/);
    expect(original.document.selection.top).toBeNull();
    expect(original.source).toEqual(f.source);
  });
  it("re-reads original bytes at persistence boundaries instead of trusting edited caches", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes),
      p = await createWardrobeProject(f.source, f.registrationBytes, [g.bytes]);
    p.archive.manifest.anchor.x = 0;
    p.registration.frames[0].points.neck.y = 7;
    p.items[0].manifest.frames[0].offset.y = 7;
    const verified = await validateWardrobeProject(p);
    expect(verified.archive.manifest.anchor.x).toBe(4);
    expect(verified.registration.frames[0].points.neck.y).toBe(4);
    expect(verified.items[0].manifest.frames[0].offset.y).toBe(3);
    p.items[0].bytes[p.items[0].bytes.length - 1] ^= 1;
    await expect(exportWardrobeProject(p)).rejects.toThrow();
  });
  it("never exposes the private source cache to mutable project bytes or parsed PNG arrays", async () => {
    const f = await fixture();
    const first = await createWardrobeProject(f.source, f.registrationBytes);
    const expectedPng = new Uint8Array(first.archive.png);
    first.archive.png.fill(0);
    first.archive.manifest.frames[0].x = 7;
    const second = await createWardrobeProject(f.source, f.registrationBytes);
    expect(second.archive.png).toEqual(expectedPng);
    expect(second.archive.manifest.frames[0].x).toBe(0);
    first.source[first.source.length - 1] ^= 1;
    await expect(validateWardrobeProject(first)).rejects.toThrow();
    expect(
      (await createWardrobeProject(f.source, f.registrationBytes)).archive.png,
    ).toEqual(expectedPng);
  });
  it("rejects duplicate garment identity without replacing the current catalog", async () => {
    const f = await fixture(),
      g = garment(f.registration, f.registrationBytes),
      p = await createWardrobeProject(f.source, f.registrationBytes, [g.bytes]);
    await expect(addWardrobeGarment(p, g.bytes)).rejects.toThrow(/unique/);
    expect(p.items).toHaveLength(1);
  });
});

describe("wardrobe V2 independent appearance persistence", () => {
  it("keeps old clothing-only V1 ZIPs byte-stable without appearance fields", async () => {
    const f = await fixture(),
      project = await createWardrobeProject(f.source, f.registrationBytes);
    const first = await exportWardrobeProject(project),
      files = unzipSync(first);
    expect(Object.keys(files)).toEqual([
      "document.json",
      "source.character.zip",
      "registration.json",
    ]);
    expect(
      JSON.parse(new TextDecoder().decode(files["document.json"])),
    ).not.toHaveProperty("appearance");
    expect(
      await exportWardrobeProject(await importWardrobeProject(first)),
    ).toEqual(first);
    expect(getWardrobeAppearanceSelection(project)).toEqual({
      hairId: null,
      faceId: null,
      hairColor: "chestnut",
    });
    expect(project.document.version).toBe(1);
    expect(() =>
      selectWardrobeAppearance(project, { hairId: "soft-crop" }),
    ).toThrow(/Load an appearance bank/);
  });
  it("saves hair, coordinated face, hair color, clothing and preview independently, then reopens offline", async () => {
    const f = await fixture(),
      shirt = garment(f.registration, f.registrationBytes),
      bank = appearanceFixture(f.registration, sha(f.registrationBytes));
    let project = await createWardrobeProject(f.source, f.registrationBytes, [
      shirt.bytes,
    ]);
    project = selectWardrobeGarment(project, "top", shirt.manifest.id);
    project = updateWardrobePreview(project, {
      action: "jump",
      facing: "left",
    });
    project = await addWardrobeAppearanceBank(project, bank.bytes);
    expect(project.document).toMatchObject({
      version: 2,
      selection: { top: shirt.manifest.id },
      preview: { action: "jump", facing: "left" },
    });
    project = selectWardrobeAppearance(project, {
      hairId: "soft-crop",
      faceId: "gentle",
      hairColor: "copper",
    });
    project = selectWardrobeGarment(project, "top", null);
    expect(getWardrobeAppearanceSelection(project)).toEqual({
      hairId: "soft-crop",
      faceId: "gentle",
      hairColor: "copper",
    });
    const bytes = await exportWardrobeProject(project),
      files = unzipSync(bytes);
    expect(files["appearance.zip"]).toEqual(bank.bytes);
    expect(files["source.character.zip"]).toEqual(f.source);
    const restored = await importWardrobeProject(bytes);
    expect(restored.document).toEqual(project.document);
    expect(restored.appearanceBank?.bytes).toEqual(bank.bytes);
    expect(await exportWardrobeProject(restored)).toEqual(bytes);
    const sameBank = await addWardrobeAppearanceBank(restored, bank.bytes);
    expect(getWardrobeAppearanceSelection(sameBank)).toEqual(
      getWardrobeAppearanceSelection(restored),
    );
    const original = selectWardrobeAppearance(restored, {
      hairId: null,
      faceId: null,
    });
    expect(original.document.preview).toEqual({
      action: "jump",
      facing: "left",
    });
    expect(original.source).toEqual(f.source);
  });
  it("rejects missing, extra, mismatched or wrong-version embedded appearance banks", async () => {
    const f = await fixture(),
      base = await createWardrobeProject(f.source, f.registrationBytes),
      bank = appearanceFixture(f.registration, sha(f.registrationBytes));
    const project = await addWardrobeAppearanceBank(base, bank.bytes),
      files = unzipSync(await exportWardrobeProject(project));
    const { ["appearance.zip"]: _bank, ...missing } = files;
    await expect(importWardrobeProject(zipSync(missing))).rejects.toThrow(
      /appearance bank/,
    );
    const v1files = unzipSync(await exportWardrobeProject(base));
    await expect(
      importWardrobeProject(
        zipSync({ ...v1files, "appearance.zip": bank.bytes }),
      ),
    ).rejects.toThrow(/appearance bank/);
    const raw = JSON.parse(new TextDecoder().decode(files["document.json"]));
    raw.appearance.bankSha256 = "0".repeat(64);
    await expect(
      importWardrobeProject(zipSync({ ...files, "document.json": json(raw) })),
    ).rejects.toThrow(/checksum/);
    raw.version = 1;
    await expect(
      importWardrobeProject(
        zipSync({ ...missing, "document.json": json(raw) }),
      ),
    ).rejects.toThrow(/V1 cannot/);
    const foreign = appearanceFixture(
      { ...f.registration, characterId: "other-character" },
      sha(f.registrationBytes),
    );
    await expect(
      addWardrobeAppearanceBank(base, foreign.bytes),
    ).rejects.toThrow(/characterId/);
  });
  it("revalidates original bank bytes rather than trusting public head geometry or page caches", async () => {
    const f = await fixture(),
      bank = appearanceFixture(f.registration, sha(f.registrationBytes));
    const project = await addWardrobeAppearanceBank(
      await createWardrobeProject(f.source, f.registrationBytes),
      bank.bytes,
    );
    project.appearanceBank!.manifest.poses[0].headBounds.height = 8;
    project.appearanceBank!.manifest.styles = [];
    project.appearanceBank!.pages[0].patch.fill(0);
    const restored = await validateWardrobeProject(project, {
      decodeGarments: false,
    });
    expect(restored.appearanceBank!.manifest).toEqual(bank.manifest);
    expect(restored.appearanceBank!.pages[0].patch).toEqual(
      bank.files["patches-0.png"],
    );
    project.appearanceBank!.bytes.fill(0);
    await expect(exportWardrobeProject(project)).rejects.toThrow();
  });
});

describe("browser native painting round-trip", () => {
  async function setup() {
    const f = await fixture(),
      a = garment(f.registration, f.registrationBytes);
    const p = selectWardrobeGarment(
      await createWardrobeProject(f.source, f.registrationBytes, [a.bytes]),
      "top",
      a.manifest.id,
    );
    const bytes = await exportClothingRecipeKit(p, a.manifest.id, 19, {
      action: "walk",
      position: 0,
    });
    return { p, a, files: unzipSync(bytes) };
  }
  const rewrite = (
    files: Record<string, Uint8Array>,
    edit: (r: any) => void,
  ) => {
    const recipe = JSON.parse(new TextDecoder().decode(files["recipe.json"]));
    edit(recipe);
    files["recipe.json"] = json(recipe);
  };
  it("rebuilds unchanged native kits deterministically without altering any decoded clothing", async () => {
    const { importPaintedPoses } = await import("./paint-import");
    const { p, a, files } = await setup();
    const before = new Uint8Array(p.items[0].bytes),
      input = zipSync(files);
    const one = await importPaintedPoses(p, input),
      two = await importPaintedPoses(p, input);
    expect(one).toEqual(two);
    expect(one.report.poses.map((p) => p.changedPixels)).toEqual([0, 0]);
    const output = unzipSync(one.bytes);
    expect(output["patches-0.png"]).toEqual(a.files["patches-0.png"]);
    expect(output["ownership-0.png"]).toEqual(a.files["ownership-0.png"]);
    expect(p.items[0].bytes).toEqual(before);
  });
  it("writes only requested native RGB pixels into their original atlas and preserves unedited poses", async () => {
    const { importPaintedPoses } = await import("./paint-import");
    const { decodeSourceRgbaPng } = await import("../core/baked-source");
    const { clothingPose } = await import("./recipe-kit");
    const { p, files } = await setup();
    const paint = decodeSourceRgbaPng(files["pose-19.png"]);
    paint.pixels.set([10, 160, 230], (4 * 8 + 2) * 4);
    files["pose-19.png"] = encodeSourceRgbaPng(paint);
    const result = await importPaintedPoses(p, zipSync(files));
    expect(result.report.poses.map((p) => p.changedPixels)).toEqual([0, 1]);
    const item = await readWardrobeGarment(
      result.bytes,
      p.registration,
      p.document.registrationSha256,
    );
    expect(clothingPose(item, 19).image.pixels).toEqual(paint.pixels);
    expect(clothingPose(item, 7)).toEqual(clothingPose(p.items[0], 7));
    expect(item.manifest.frames).toEqual(p.items[0].manifest.frames);
    expect(item.pages[0].ownership).toEqual(p.items[0].pages[0].ownership);
    expect(result.report.output.sha256).toBe(sha(result.bytes));
  });
  it.each(["alpha", "outside", "mask"])(
    "rejects %s edits even with recomputed input hashes",
    async (fault) => {
      const { importPaintedPoses } = await import("./paint-import");
      const { decodeSourceRgbaPng } = await import("../core/baked-source");
      const { p, files } = await setup();
      const file = fault === "mask" ? "mask-19.png" : "pose-19.png";
      const image = decodeSourceRgbaPng(files[file]);
      if (fault === "alpha") image.pixels[(4 * 8 + 2) * 4 + 3] = 1;
      else if (fault === "outside") image.pixels[0] = 255;
      else image.pixels.fill(255, 0, 4);
      files[file] = encodeSourceRgbaPng(image);
      rewrite(files, (r) => {
        r.poseOverrides.find((v: any) => v.frameId === 19)[
          fault === "mask" ? "mask" : "image"
        ].sha256 = sha(files[file]);
      });
      await expect(importPaintedPoses(p, zipSync(files))).rejects.toThrow(
        fault === "alpha"
          ? /alpha/
          : fault === "outside"
            ? /ownership/
            : /mask/,
      );
    },
  );
  it.each([
    "duplicate",
    "registration",
    "not-worn",
    "hash",
    "unknown-path",
    "identity",
    "extra-png",
    "palette-rule",
  ])("rejects invalid %s kits atomically", async (fault) => {
    const { importPaintedPoses } = await import("./paint-import");
    const { p, files } = await setup();
    const snapshot = new Uint8Array(p.items[0].bytes);
    if (fault === "registration") files["registration.json"] = json({});
    if (fault === "not-worn") p.document.selection.top = null;
    if (fault === "unknown-path") files["../escape.png"] = new Uint8Array([1]);
    rewrite(files, (r) => {
      if (fault === "duplicate") r.poseOverrides.push(r.poseOverrides[0]);
      if (fault === "hash") r.poseOverrides[0].image.sha256 = "f".repeat(64);
      if (fault === "identity") r.output.id = p.items[0].manifest.id;
      if (fault === "extra-png") r.poseOverrides = r.poseOverrides.slice(0, 1);
      if (fault === "palette-rule") r.materials = [];
    });
    await expect(importPaintedPoses(p, zipSync(files))).rejects.toThrow();
    expect(p.items[0].bytes).toEqual(snapshot);
  });
  it("cancels a multi-pose build after partial validation without mutating accepted artwork", async () => {
    const { importPaintedPoses } = await import("./paint-import");
    const { p, files } = await setup();
    const controller = new AbortController(),
      snapshot = new Uint8Array(p.items[0].bytes);
    await expect(
      importPaintedPoses(p, zipSync(files), {
        signal: controller.signal,
        onProgress: (n) => {
          if (n === 1) controller.abort();
        },
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(p.items[0].bytes).toEqual(snapshot);
  });
});
