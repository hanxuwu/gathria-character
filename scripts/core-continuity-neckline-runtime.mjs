// Real importer / compositor / save / independent CharacterPack export proof.
// Native action playback is diagnostic; gameplay routes are intentionally unchanged.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createServer } from "vite";
const root = resolve("."),
  temp = "/tmp/core-continuity-neckline/runtime",
  out = "docs/core-look-continuity/neckline";
const bytes = async (p) => new Uint8Array(await readFile(resolve(root, p)));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const study = JSON.parse(
  await readFile("artwork/core-look-continuity/neckline/finish.json", "utf8"),
);
assert.equal(study.status, "PACKAGED_CANDIDATE");
assert.ok(
  study.items.some((item) => item.package),
  "at least one packaged candidate is required",
);
const profile = await bytes(
  "artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json",
);
assert.equal(sha(profile), study.permissionProfileSha256);
const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
});
const reports = [];
try {
  const project = await server.ssrLoadModule("/src/wardrobe/project.ts");
  const comp = await server.ssrLoadModule("/src/wardrobe/compositor.ts");
  const png = await server.ssrLoadModule("/src/core/baked-source.ts");
  const pack = await server.ssrLoadModule("/src/core/pack.ts");
  const perms = await server.ssrLoadModule(
    "/src/wardrobe/neckline-permissions.ts",
  );
  assert.equal(perms.FEMALE_COLLAR_OCCLUSION_PERMISSION_SHA256, sha(profile));
  const src = await bytes("docs/kling-motion/exports/female.character.zip"),
    reg = await bytes("docs/kling-wardrobe/registration/female.json");
  assert.equal(sha(src), study.sourceSha256);
  assert.equal(sha(reg), study.registrationSha256);
  await mkdir(temp, { recursive: true });
  for (const item of study.items.filter((item) => item.package)) {
    const candidate = await bytes(item.package.path),
      beforeBytes = await bytes(item.baselinePath);
    assert.equal(sha(candidate), item.package.sha256);
    assert.equal(sha(beforeBytes), item.baselineSha256);
    let after = await project.createWardrobeProject(src, reg, [candidate]),
      before = await project.createWardrobeProject(src, reg, [beforeBytes]);
    after = project.selectWardrobeGarment(after, "fullBody", item.package.id);
    before = project.selectWardrobeGarment(
      before,
      "fullBody",
      before.items[0].manifest.id,
    );
    assert.deepEqual(
      after.items[0].manifest.frames,
      before.items[0].manifest.frames,
      "native frame placement and ownership bounds remain unchanged",
    );
    assert.equal(after.items[0].pages.length, before.items[0].pages.length);
    for (let page = 0; page < after.items[0].pages.length; page++)
      assert.deepEqual(
        png.decodeSourceRgbaPng(after.items[0].pages[page].ownership),
        png.decodeSourceRgbaPng(before.items[0].pages[page].ownership),
        `decoded ownership page ${page} must remain unchanged`,
      );
    const ra = await comp.createWardrobeCompositor(after),
      rb = await comp.createWardrobeCompositor(before);
    const changed = [];
    for (const frame of after.archive.manifest.frames) {
      const a = ra.renderFrame(frame.id),
        b = rb.renderFrame(frame.id),
        record = item.frames.find((f) => f.frameId === frame.id);
      const eq = Buffer.from(a.pixels).equals(Buffer.from(b.pixels));
      assert.equal(
        eq,
        !record,
        `unexpected frame delta ${item.look}/${frame.id}`,
      );
      if (record) {
        assert.equal(
          sha(b.pixels),
          record.beforeRgbaSha256,
          `baseline artwork ${item.look}/${frame.id}`,
        );
        assert.equal(
          sha(a.pixels),
          record.afterRgbaSha256,
          `candidate artwork ${item.look}/${frame.id}`,
        );
        const allowed = new Uint8Array(frame.width * frame.height);
        for (const r of record.changedRuns)
          allowed.fill(
            1,
            r.y * frame.width + r.x0,
            r.y * frame.width + r.x1 + 1,
          );
        let actualChanged = 0;
        for (let pixel = 0; pixel < allowed.length; pixel++) {
          const offset = pixel * 4;
          assert.equal(
            a.pixels[offset + 3],
            b.pixels[offset + 3],
            `alpha ${item.look}/${frame.id}/${pixel}`,
          );
          if (
            a.pixels[offset] !== b.pixels[offset] ||
            a.pixels[offset + 1] !== b.pixels[offset + 1] ||
            a.pixels[offset + 2] !== b.pixels[offset + 2]
          ) {
            assert.equal(
              allowed[pixel],
              1,
              `outside documented garment-side finish ${item.look}/${frame.id}/${pixel}`,
            );
            actualChanged++;
          }
        }
        changed.push({
          frameId: frame.id,
          beforeRgbaSha256: sha(b.pixels),
          afterRgbaSha256: sha(a.pixels),
          actualChangedPixels: actualChanged,
          authoredChangedPixels: record.changedPixels,
          allAlphaExact: true,
          outsideAuthoredCollarExact: true,
        });
      }
      {
        await writeFile(
          `${temp}/${item.look}-${frame.id}-after.png`,
          png.encodeSourceRgbaPng(a),
        );
        await writeFile(
          `${temp}/${item.look}-${frame.id}-before.png`,
          png.encodeSourceRgbaPng(b),
        );
      }
    }
    const saved = await project.exportWardrobeProject(after),
      reopened = await project.importWardrobeProject(saved);
    assert.deepEqual(reopened.document.selection, after.document.selection);
    const rc = await comp.createWardrobeCompositor(reopened);
    for (const frame of after.archive.manifest.frames)
      assert.deepEqual(
        rc.renderFrame(frame.id).pixels,
        ra.renderFrame(frame.id).pixels,
      );
    const exported = await comp.exportWardrobeCharacterPack(reopened, {
      name: `Kling female ${item.look} · finished neckline`,
    });
    const archive = pack.readPortableCharacterPackArchive(exported),
      images = [archive.png, ...(archive.additionalPngs ?? [])].map((bytes) =>
        png.decodeSourceRgbaPng(bytes),
      );
    assert.deepEqual(
      archive.manifest.animations,
      after.archive.manifest.animations,
    );
    for (const frame of archive.manifest.frames) {
      const image = images[frame.page ?? 0],
        expected = ra.renderFrame(frame.id);
      for (let y = 0; y < frame.height; y++) {
        const offset = ((frame.y + y) * image.width + frame.x) * 4;
        assert.deepEqual(
          image.pixels.subarray(offset, offset + frame.width * 4),
          expected.pixels.subarray(
            y * frame.width * 4,
            (y + 1) * frame.width * 4,
          ),
        );
      }
    }
    const metadata = JSON.stringify(archive.config);
    assert.ok(metadata.includes("gathria-neckline-collar-occlusion"));
    assert.ok(metadata.includes("authored-collar-coverage"));
    assert.ok(metadata.includes(sha(profile)));
    await writeFile(`${temp}/${item.look}.wardrobe.zip`, saved);
    await writeFile(`${temp}/${item.look}.character.zip`, exported);
    reports.push({
      look: item.look,
      id: item.package.id,
      candidatePath: item.package.path,
      candidateSha256: sha(candidate),
      baselineSha256: sha(beforeBytes),
      frames: after.archive.manifest.frames.length,
      changed,
      unchangedFrames: after.archive.manifest.frames.length - changed.length,
      animations: after.archive.manifest.animations,
      allDecodedOwnershipPagesExact: true,
      saveReopenAllFramesExact: true,
      independentExportAllFramesExact: true,
      exportMetadataNamesAuthoredCoverage: true,
      projectSha256: sha(saved),
      characterPackSha256: sha(exported),
    });
    console.log(
      JSON.stringify({
        look: item.look,
        passed: true,
        frames: after.archive.manifest.frames.length,
        changed: changed.length,
      }),
    );
    ra.dispose();
    rb.dispose();
    rc.dispose();
  }
  await writeFile(
    `${out}/runtime-report.json`,
    JSON.stringify(
      {
        format: "gathria-female-clothing-side-finish-production-check",
        version: 1,
        passed: true,
        sourceSha256: study.sourceSha256,
        registrationSha256: study.registrationSha256,
        profileSha256: sha(profile),
        items: reports,
        scope:
          "Real wardrobe importer/compositor/save/reopen/native CharacterPack export. The approved local shoulder and late cloth-side changes, with no timeline/route/source change. GIFs rendered from these actual composed PNGs. Existing authored-collar V1 coverage remains unchanged. Ownership masks remain exactly unchanged; no additional cloth or skin coverage is introduced.",
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  await server.close();
}
