/** Source-bound acceptance for the additive original-view outfit collections.
 * Clothes-only source protection is checked separately from styled characters.
 * This is production importer/compositor/exporter verification, not browser UI.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { unzipSync } from "fflate";
import { build } from "esbuild";
import { createServer } from "vite";

export async function verifyCollection({
  collection,
  idPrefix,
  formatPrefix,
  producer,
  groupSize = 8,
}) {
  assert(
    Number.isInteger(groupSize) && groupSize >= 1 && groupSize <= 16,
    "Invalid group size",
  );
  assert(/^kling-[a-z0-9-]+$/.test(collection), "Invalid collection path");
  assert(/^[a-z0-9]+-$/.test(idPrefix), "Invalid ID prefix");
  assert(/^gathria-[a-z0-9-]+$/.test(formatPrefix), "Invalid report prefix");
  const root = resolve(fileURLToPath(new URL("../../", import.meta.url)));
  const { values } = parseArgs({
    options: {
      group: { type: "string" },
      items: { type: "string" },
      "reuse-valid": { type: "boolean", default: false },
      temporary: { type: "string", default: `.review-tmp/${collection}` },
    },
  });
  const groups = ["male-day", "male-evening", "female-day", "female-evening"];
  assert(
    groups.includes(values.group),
    "Pass --group male-day|male-evening|female-day|female-evening",
  );
  const group = values.group;
  const local = (path) => {
    assert.equal(typeof path, "string");
    const result = resolve(root, path.replace(/^\//, ""));
    assert(result.startsWith(root + sep), `Asset escaped repository: ${path}`);
    return result;
  };
  const relative = (path) =>
    path.startsWith(root + sep) ? path.slice(root.length + 1) : path;
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const bytes = async (path) => new Uint8Array(await readFile(local(path)));
  const json = async (path, value) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(value, null, 2) + "\n");
  };
  const chosen = values.items?.split(",").map((id) => id.trim());
  if (chosen)
    assert(
      chosen.every((id) => /^[a-z0-9-]+$/.test(id)),
      "Invalid item selection",
    );
  const out = local(`docs/${collection}/acceptance/${group}`);
  const temp = local(`${values.temporary}/${group}`);
  await mkdir(out, { recursive: true });
  await mkdir(temp, { recursive: true });
  const summaryFile = chosen
    ? `summary-partial-${sha(JSON.stringify([...new Set(chosen)].sort())).slice(0, 16)}.json`
    : "summary.json";
  // A new or failed rerun must not retain an earlier success marker. Partial
  // workers have deterministic, disjoint summary names bounded below NAME_MAX.
  await json(resolve(out, summaryFile), {
    format: `${formatPrefix}-group-acceptance`,
    version: 2,
    collection,
    group,
    groupSize,
    requestedItems: chosen ?? null,
    completeGroup: false,
    allTechnicalChecksPassed: false,
    startedAt: new Date().toISOString(),
  });
  const releasePath = `docs/${collection}/${group}/release.json`;
  const releaseBytes = await bytes(releasePath);
  const release = JSON.parse(Buffer.from(releaseBytes).toString("utf8"));
  assert.equal(release.version, 1);
  assert.equal(release.group, group);
  assert.equal(
    release.character,
    group.startsWith("female") ? "female" : "male",
  );
  assert.equal(
    release.items.length,
    groupSize,
    "A final group must contain its configured number of independently identified garments",
  );
  assert.equal(new Set(release.items.map((row) => row.id)).size, groupSize);
  const items = release.items.filter(
    (row) => !chosen || chosen.includes(row.id),
  );
  if (chosen) assert.equal(items.length, new Set(chosen).size);
  assert(items.length > 0);
  const catalogBytes = await bytes("docs/kling-wardrobe/catalog.json");
  const catalog = JSON.parse(Buffer.from(catalogBytes).toString("utf8"));
  const entry = catalog.characters.find((row) => row.key === release.character);
  assert(entry);
  if (release.sourceUrl) assert.equal(release.sourceUrl, entry.sourceUrl);
  if (release.registrationUrl)
    assert.equal(release.registrationUrl, entry.registrationUrl);
  const expectedFrameCount = release.character === "male" ? 88 : 96;
  // Fingerprint the actual local dependency graph, including transitive pack,
  // appearance and protection modules. UI/catalog additions are not runtime inputs.
  const dependencyProbe = await build({
    absWorkingDir: root,
    entryPoints: [
      "src/wardrobe/project.ts",
      "src/wardrobe/compositor.ts",
      "src/wardrobe/action-gif.ts",
      "src/core/gameplay-motion.ts",
      "src/core/pack.ts",
      "src/core/baked-source.ts",
    ],
    bundle: true,
    write: false,
    metafile: true,
    outdir: `.review-tmp/${collection}/dependency-graph`,
    platform: "node",
    format: "esm",
  });
  const codePaths = [
    ...new Set([
      producer,
      relative(fileURLToPath(import.meta.url)),
      "package.json",
      "package-lock.json",
      ...Object.keys(dependencyProbe.metafile.inputs).filter(
        (path) => !path.startsWith("node_modules/"),
      ),
    ]),
  ].sort();
  const codeSha256 = Object.fromEntries(
    await Promise.all(
      codePaths.map(async (path) => [path, sha(await bytes(path))]),
    ),
  );
  const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  const avatarChoices =
    release.character === "male"
      ? [
          { hairId: "side-part", hairColor: "espresso", faceId: "gentle-v2" },
          { hairId: "soft-curls", hairColor: "chestnut", faceId: "gentle-v2" },
          { hairId: "airy-tousle", hairColor: "chestnut", faceId: "joyful-v2" },
        ]
      : [
          { hairId: "soft-bob", hairColor: "chestnut", faceId: "gentle-v2" },
          { hairId: "ribbon-pony", hairColor: "copper", faceId: "joyful-v2" },
          {
            hairId: "romantic-waves",
            hairColor: "espresso",
            faceId: "gentle-v2",
          },
        ];
  function appearanceFor(index) {
    const selection = avatarChoices[index % avatarChoices.length];
    const bank = [
      {
        url: entry.appearanceBankUrl,
        sha256: entry.appearanceRevision.bankSha256,
        bankId: entry.appearanceRevision.bankId,
        styles: entry.appearanceStyles,
      },
      ...(entry.appearanceLibraries ?? []),
    ].find(
      (row) =>
        row.styles.some((style) => style.id === selection.hairId) &&
        row.styles.some((style) => style.id === selection.faceId),
    );
    assert(bank, `No existing appearance bank for ${selection.hairId}`);
    return {
      url: bank.url,
      sha256: bank.sha256,
      bankId: bank.bankId,
      selection,
    };
  }
  function selectedBanks(item) {
    const selection = item.preset.selection;
    assert.equal(item.preset.id.startsWith(idPrefix), true);
    assert(/^[a-z0-9-]+$/.test(item.preset.id), "Unsafe preset file name");
    assert.deepEqual(Object.keys(selection).sort(), [
      "bottom",
      "fullBody",
      "shoes",
      "top",
    ]);
    assert(Object.values(selection).includes(item.id));
    const ids = [...new Set(Object.values(selection).filter(Boolean))];
    return ids.map((id) => {
      const record =
        id === item.id
          ? { id, url: item.file, sha256: item.sha256 }
          : entry.items.find((row) => row.id === id);
      assert(record, `${item.id}: unknown selected garment ${id}`);
      return { id: record.id, url: record.url, sha256: record.sha256 };
    });
  }
  const server = await createServer({
    root,
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const reports = [];
  try {
    const {
      createWardrobeProject,
      selectWardrobeGarment,
      addWardrobeAppearanceBank,
      selectWardrobeAppearance,
      exportWardrobeProject,
      importWardrobeProject,
    } = await server.ssrLoadModule("/src/wardrobe/project.ts");
    const { createWardrobeCompositor, exportWardrobeCharacterPack } =
      await server.ssrLoadModule("/src/wardrobe/compositor.ts");
    const { encodeSourceRgbaPng, decodeSourceRgbaPng } =
      await server.ssrLoadModule("/src/core/baked-source.ts");
    const { resolveGameplayMotion, readGameplayMotion } =
      await server.ssrLoadModule("/src/core/gameplay-motion.ts");
    const { readPortableCharacterPackArchive } =
      await server.ssrLoadModule("/src/core/pack.ts");
    const compactBundle = await build({
      stdin: {
        contents:
          'export { compactGifFrame } from "./src/wardrobe/action-gif.ts";',
        resolveDir: root,
      },
      bundle: true,
      platform: "node",
      format: "esm",
      write: false,
    });
    const { compactGifFrame } = await import(
      `data:text/javascript;base64,${Buffer.from(compactBundle.outputFiles[0].contents).toString("base64")}`
    );

    function archiveManifest(archive) {
      return JSON.parse(Buffer.from(archive["manifest.json"]).toString("utf8"));
    }
    // Keep only immutable baseline metadata, masks and alpha; avoid decoding
    // the same old garment's RGB atlas for every new design. Each input is still
    // SHA-checked before and after its complete production acceptance.
    const baselineGeometryCache = new Map();
    function baselineGeometry(data) {
      const digest = sha(data);
      if (baselineGeometryCache.has(digest))
        return baselineGeometryCache.get(digest);
      const archive = unzipSync(data),
        manifest = archiveManifest(archive);
      const pages = new Map();
      for (const page of manifest.pages) {
        const decoded = decodeSourceRgbaPng(archive[page.file]);
        const alpha = new Uint8Array(decoded.width * decoded.height);
        for (let i = 0; i < alpha.length; i++)
          alpha[i] = decoded.pixels[i * 4 + 3];
        pages.set(page.file, {
          width: decoded.width,
          height: decoded.height,
          alpha,
          mask: archive[page.maskFile],
        });
      }
      const result = { manifest, pages };
      baselineGeometryCache.set(digest, result);
      return result;
    }
    function verifyGarmentGeometry(currentBytes, baselineBytes) {
      const current = unzipSync(currentBytes),
        baseline = baselineGeometry(baselineBytes);
      const a = archiveManifest(current),
        b = baseline.manifest;
      for (const key of [
        "version",
        "slot",
        "characterId",
        "sourceSha256",
        "registrationSha256",
        "frameWidth",
        "frameHeight",
        "pages",
        "frames",
        "handProtectionReviews",
        "necklinePermissionProfile",
      ])
        assert.deepEqual(a[key], b[key], `${a.id}: changed baseline ${key}`);
      let alphaPixels = 0;
      for (const page of a.pages) {
        const before = baseline.pages.get(page.file);
        assert.deepEqual(
          current[page.maskFile],
          before.mask,
          `${a.id}: ownership PNG differs`,
        );
        const after = decodeSourceRgbaPng(current[page.file]);
        assert.equal(after.width, before.width);
        assert.equal(after.height, before.height);
        for (let at = 0; at < before.alpha.length; at++) {
          if (after.pixels[at * 4 + 3] !== before.alpha[at])
            assert.fail(`${a.id}: changed cloth alpha at ${page.file}:${at}`);
        }
        alphaPixels += before.alpha.length;
      }
      return {
        baselineId: b.id,
        atlasGeometryExact: true,
        ownershipPngBytesExact: true,
        alphaExact: true,
        alphaPixelsChecked: alphaPixels,
        permissionsExact: true,
      };
    }
    function ownershipPages(project) {
      return project.items.map((item) => ({
        item,
        frames: new Map(
          item.manifest.frames.map((frame) => [frame.frameId, frame]),
        ),
        pages: item.pages.map((page) => {
          const decoded = decodeSourceRgbaPng(page.ownership);
          const alpha = new Uint8Array(decoded.width * decoded.height);
          for (let i = 0; i < alpha.length; i++)
            alpha[i] = decoded.pixels[i * 4 + 3];
          return { width: decoded.width, alpha };
        }),
      }));
    }
    function verifyUnownedSource(source, dressed, frameId, masks) {
      assert.equal(source.width, dressed.width);
      assert.equal(source.height, dressed.height);
      const owned = new Uint8Array(source.width * source.height);
      for (const { frames, pages } of masks) {
        const frame = frames.get(frameId);
        assert(frame);
        const page = pages[frame.page],
          r = frame.rect,
          o = frame.offset;
        for (let y = 0; y < r.height; y++)
          for (let x = 0; x < r.width; x++)
            if (page.alpha[(r.y + y) * page.width + r.x + x] === 255)
              owned[(o.y + y) * source.width + o.x + x] = 1;
      }
      let checked = 0;
      for (let p = 0; p < owned.length; p++) {
        if (owned[p]) continue;
        const i = p * 4;
        if (
          source.pixels[i] !== dressed.pixels[i] ||
          source.pixels[i + 1] !== dressed.pixels[i + 1] ||
          source.pixels[i + 2] !== dressed.pixels[i + 2] ||
          source.pixels[i + 3] !== dressed.pixels[i + 3]
        )
          assert.fail(
            `Source changed outside selected clothing ownership at ${frameId}:${p % source.width},${Math.floor(p / source.width)}`,
          );
        checked++;
      }
      return checked;
    }

    for (const item of items) {
      assert(/^[a-z0-9-]+$/.test(item.id));
      assert(item.id.startsWith(idPrefix), "Unexpected collection garment ID");
      const startedAt = performance.now();
      const index = release.items.findIndex((row) => row.id === item.id);
      const appearance = appearanceFor(index),
        garments = selectedBanks(item);
      const folder = resolve(out, item.id),
        artifacts = resolve(temp, item.id);
      await mkdir(folder, { recursive: true });
      await mkdir(resolve(artifacts, "compact"), { recursive: true });
      const inputs = [
        entry.sourceUrl,
        entry.registrationUrl,
        item.sourceTemplate,
        appearance.url,
        ...(item.donor?.file ? [item.donor.file] : []),
        ...garments.map((g) => g.url),
      ];
      const inputsSha256 = Object.fromEntries(
        await Promise.all(
          inputs.map(async (path) => [path, sha(await bytes(path))]),
        ),
      );
      if (item.donor?.file)
        assert.equal(
          inputsSha256[item.donor.file],
          item.donor.sha256,
          `${item.id}: donor SHA`,
        );
      const signature = sha(
        JSON.stringify({
          item,
          appearance,
          garments,
          inputsSha256,
          codeSha256,
        }),
      );
      if (values["reuse-valid"]) {
        try {
          const previous = JSON.parse(
            await readFile(resolve(folder, "report.json"), "utf8"),
          );
          assert(previous.passed && previous.nativeThumbnail?.frameId === 0);
          assert.equal(previous.inputSignature, signature);
          for (const file of [
            ...previous.nativePreviews,
            ...previous.compactFrames,
            previous.roundTrip.editableProject,
            previous.roundTrip.characterPack,
          ])
            assert.equal(sha(await readFile(local(file.file))), file.sha256);
          reports.push(previous);
          console.log(`${group}/${item.id}: reusing exact evidence`);
          continue;
        } catch {
          /* Incomplete or stale evidence must be produced again. */
        }
      }
      await json(resolve(folder, "report.json"), {
        format: `${formatPrefix}-complete-look-acceptance`,
        version: 2,
        passed: false,
        group,
        id: item.id,
        inputSignature: signature,
        startedAt: new Date().toISOString(),
      });
      const source = await bytes(entry.sourceUrl),
        registration = await bytes(entry.registrationUrl);
      const banks = await Promise.all(
        garments.map(async (g) => {
          const data = await bytes(g.url);
          assert.equal(sha(data), g.sha256, `${g.id}: expected SHA`);
          return data;
        }),
      );
      const newBank = banks[garments.findIndex((g) => g.id === item.id)];
      const baselineBytes = await bytes(item.sourceTemplate);
      const declaredBaseline = item.baseSha256 ?? item.sourceTemplateSha256;
      if (declaredBaseline)
        assert.equal(
          sha(baselineBytes),
          declaredBaseline,
          `${item.id}: declared baseline changed`,
        );
      const geometry = verifyGarmentGeometry(newBank, baselineBytes);
      let project = await createWardrobeProject(source, registration, banks);
      for (const [slot, id] of Object.entries(item.preset.selection))
        project = selectWardrobeGarment(project, slot, id);
      assert.deepEqual(project.document.selection, item.preset.selection);
      assert.equal(project.archive.manifest.frames.length, expectedFrameCount);
      let renderer = await createWardrobeCompositor(project);
      let masks = ownershipPages(project);
      const clothHashes = [],
        nativePreviews = [];
      let nativeThumbnail;
      assert.equal(renderer.sourceManifest.animations.idle.frames[0], 0);
      try {
        for (const frame of renderer.sourceManifest.frames) {
          const sourceFrame = renderer.renderSourceFrame(frame.id),
            image = renderer.renderFrame(frame.id);
          const checked = verifyUnownedSource(
            sourceFrame,
            image,
            frame.id,
            masks,
          );
          clothHashes.push({
            frameId: frame.id,
            rgbaSha256: sha(image.pixels),
            sourcePixelsChecked: checked,
          });
          if (frame.id === 0) {
            const png = encodeSourceRgbaPng(image);
            const file = local(
              `docs/${collection}/thumbnails/native/${release.character}-${item.preset.id}.png`,
            );
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, png);
            nativeThumbnail = {
              file: relative(file),
              frameId: 0,
              stage: "clothes-only",
              presetId: item.preset.id,
              sha256: sha(png),
              bytes: png.length,
              width: image.width,
              height: image.height,
            };
            // One file serves native acceptance, thumbnail derivation and UI download parity.
            nativePreviews.push(nativeThumbnail);
          }
        }
      } finally {
        renderer.dispose();
        renderer = null;
        masks = null;
        global.gc?.();
      }
      const appearanceBytes = await bytes(appearance.url);
      assert.equal(sha(appearanceBytes), appearance.sha256);
      project = await addWardrobeAppearanceBank(project, appearanceBytes);
      project = selectWardrobeAppearance(project, appearance.selection);
      const motion = resolveGameplayMotion(
        project.archive.manifest,
        project.document.sourceSha256,
        project.archive.config,
      );
      assert(motion);
      assert.equal(motion.characterId, release.character);
      assert.equal(motion.view, "original");
      assert.equal(motion.actions.jump.loop, false);
      renderer = await createWardrobeCompositor(project);
      const hashes = [],
        compactFrames = [];
      const previewIds = new Set([
        motion.actions.idle.frames[0],
        motion.actions.run.frames[
          Math.floor(motion.actions.run.frames.length / 3)
        ],
        release.character === "male" ? 86 : 89,
        102,
        109,
      ]);
      try {
        for (const frame of renderer.sourceManifest.frames) {
          const image = renderer.renderFrame(frame.id);
          hashes.push({
            frameId: frame.id,
            rgbaSha256: sha(image.pixels),
            width: image.width,
            height: image.height,
          });
          // Constant 1/4 display scale for the gallery only; native exports stay untouched.
          const compact = compactGifFrame(
            compactGifFrame(image, "right"),
            "right",
          );
          const png = encodeSourceRgbaPng(compact),
            file = resolve(artifacts, "compact", `${frame.id}.png`);
          await writeFile(file, png);
          compactFrames.push({
            frameId: frame.id,
            file: relative(file),
            sha256: sha(png),
            width: compact.width,
            height: compact.height,
          });
          if (previewIds.has(frame.id)) {
            const native = encodeSourceRgbaPng(image),
              file = resolve(folder, `frame-${frame.id}-styled.png`);
            await writeFile(file, native);
            nativePreviews.push({
              file: relative(file),
              frameId: frame.id,
              stage: "styled",
              sha256: sha(native),
            });
          }
        }
        const saved = await exportWardrobeProject(project);
        const savedPath = resolve(artifacts, "project.wardrobe.zip");
        await writeFile(savedPath, saved);
        let reopened = await importWardrobeProject(saved);
        assert.deepEqual(reopened.document, project.document);
        assert.deepEqual(reopened.source, project.source);
        assert.deepEqual(reopened.registrationBytes, project.registrationBytes);
        let reopenedRenderer = await createWardrobeCompositor(reopened);
        try {
          for (const frame of hashes)
            assert.equal(
              sha(reopenedRenderer.renderFrame(frame.frameId).pixels),
              frame.rgbaSha256,
              `${item.id}: reopened frame ${frame.frameId}`,
            );
        } finally {
          reopenedRenderer.dispose();
          reopenedRenderer = null;
          reopened = null;
          global.gc?.();
        }
        const exported = await exportWardrobeCharacterPack(project, {
          gameplayMotion: motion,
        });
        assert(
          exported.byteLength <= 64 * 1024 * 1024,
          "CharacterPack exceeds the unchanged 64 MiB budget",
        );
        const exportedPath = resolve(artifacts, "export.character.zip");
        await writeFile(exportedPath, exported);
        let portable = readPortableCharacterPackArchive(exported);
        assert.deepEqual(portable.manifest.animations, motion.actions);
        assert.deepEqual(
          readGameplayMotion(portable.manifest, portable.config),
          motion,
        );
        assert.deepEqual(portable.manifest.anchor, renderer.manifest.anchor);
        const expected = new Map(hashes.map((frame) => [frame.frameId, frame]));
        const checked = new Set(),
          atlas = [portable.png, ...(portable.additionalPngs ?? [])];
        for (let pageIndex = 0; pageIndex < atlas.length; pageIndex++) {
          let page = decodeSourceRgbaPng(atlas[pageIndex]);
          for (const f of portable.manifest.frames.filter(
            (frame) => (frame.page ?? 0) === pageIndex,
          )) {
            const pixels = new Uint8Array(f.width * f.height * 4);
            for (let y = 0; y < f.height; y++)
              pixels.set(
                page.pixels.subarray(
                  ((f.y + y) * page.width + f.x) * 4,
                  ((f.y + y) * page.width + f.x + f.width) * 4,
                ),
                y * f.width * 4,
              );
            assert.equal(
              sha(pixels),
              expected.get(f.id)?.rgbaSha256,
              `${item.id}: independent atlas frame ${f.id}`,
            );
            checked.add(f.id);
          }
          page = null;
          global.gc?.();
        }
        assert.equal(checked.size, expectedFrameCount);
        portable = null;
        const report = {
          format: `${formatPrefix}-complete-look-acceptance`,
          version: 2,
          passed: true,
          group,
          id: item.id,
          name: item.name,
          cnName: item.cnName,
          character: release.character,
          preset: item.preset,
          appearance,
          sourceTemplate: item.sourceTemplate,
          baselineSha256: sha(baselineBytes),
          garmentGeometry: geometry,
          baseCommit,
          producer,
          inputSignature: signature,
          codeSha256,
          inputsSha256,
          catalogSha256AtCapture: sha(catalogBytes),
          sourceSha256: sha(source),
          registrationSha256: sha(registration),
          profileId: motion.id,
          actions: motion.actions,
          motion,
          nativeFrames: hashes.length,
          styledFrameSize: { width: hashes[0].width, height: hashes[0].height },
          anchor: renderer.manifest.anchor,
          nativePreviews,
          nativeThumbnail,
          elapsedMs: Math.round(performance.now() - startedAt),
          compactFrames,
          clothesOnly: {
            nativeFrames: clothHashes.length,
            sourceOutsideSelectedOwnershipExact: true,
            checkedSourcePixels: clothHashes.reduce(
              (n, row) => n + row.sourcePixelsChecked,
              0,
            ),
            rendererHeadAndHandProtectionValidated: true,
            frameHashes: clothHashes,
          },
          styledFrameHashes: hashes,
          roundTrip: {
            savedProjectAllFramesPixelExact: true,
            sourceAndRegistrationByteExact: true,
            independentPackAllFramesPixelExact: true,
            independentGameplayMetadataExact: true,
            anchorExact: true,
            editableProject: {
              file: relative(savedPath),
              sha256: sha(saved),
              bytes: saved.length,
            },
            characterPack: {
              file: relative(exportedPath),
              sha256: sha(exported),
              bytes: exported.length,
            },
          },
          visualAcceptance:
            "Requires separate actual-image review; numeric checks do not prove every seam is natural.",
        };
        for (const [path, hash] of Object.entries(inputsSha256))
          assert.equal(
            sha(await bytes(path)),
            hash,
            `${path}: changed during acceptance`,
          );
        await json(resolve(folder, "report.json"), report);
        reports.push(report);
        console.log(
          `${group}/${item.id}: ${expectedFrameCount} clothes-only + styled native frames; source protection, save/reopen and independent pack exact`,
        );
      } finally {
        renderer?.dispose();
        renderer = null;
        project = null;
        global.gc?.();
      }
    }
    for (const [path, hash] of Object.entries(codeSha256))
      assert.equal(
        sha(await bytes(path)),
        hash,
        `${path}: code changed during acceptance`,
      );
    assert.equal(
      sha(await bytes(releasePath)),
      sha(releaseBytes),
      "Release changed during acceptance",
    );
    const summary = {
      format: `${formatPrefix}-group-acceptance`,
      version: 2,
      collection,
      groupSize,
      group,
      character: release.character,
      producer,
      codeSha256,
      releasePath,
      releaseSha256: sha(releaseBytes),
      baseCommit,
      completeGroup: reports.length === release.items.length,
      cases: reports.length,
      nativeFrames: reports.reduce((n, row) => n + row.nativeFrames, 0),
      allTechnicalChecksPassed: true,
      scope:
        "Original-view garments. All source poses checked clothes-only and with explicitly recorded existing hair/expression. True production save/reopen and independent export. No browser interaction or universal visual perfection inferred.",
      records: reports.map((row) => ({
        id: row.id,
        name: row.name,
        cnName: row.cnName,
        inputSignature: row.inputSignature,
        report: `${row.id}/report.json`,
        nativeFrames: row.nativeFrames,
        appearance: row.appearance.selection,
        nativeThumbnail: row.nativeThumbnail,
        elapsedMs: row.elapsedMs,
        wardrobeSha256: row.roundTrip.editableProject.sha256,
        packSha256: row.roundTrip.characterPack.sha256,
      })),
    };
    await json(resolve(out, summaryFile), summary);
    console.log(
      JSON.stringify({
        group,
        cases: summary.cases,
        nativeFrames: summary.nativeFrames,
        completeGroup: summary.completeGroup,
      }),
    );
  } finally {
    await server.close();
  }
}
