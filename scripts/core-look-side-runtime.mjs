// Validate candidate assets using the real project/compositor/export pipeline.
// Authoring's independent native PNG proof is compared with actual runtime RGBA.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createServer } from "vite";
const root = resolve(".");
const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
});
const sha = (b) => createHash("sha256").update(b).digest("hex");
const bytes = async (path) =>
  new Uint8Array(await readFile(resolve(root, path)));
const report = {
  format: "gathria-core-side-runtime-review",
  version: 1,
  passed: false,
  items: [],
};
try {
  const project = await server.ssrLoadModule("/src/wardrobe/project.ts");
  const compositor = await server.ssrLoadModule("/src/wardrobe/compositor.ts");
  const png = await server.ssrLoadModule("/src/core/baked-source.ts");
  const pack = await server.ssrLoadModule("/src/core/pack.ts");
  const recipe = JSON.parse(
    await readFile(
      resolve(root, "artwork/core-look-release/side/fit-controls.json"),
      "utf8",
    ),
  );
  await mkdir("/tmp/core-side-runtime", { recursive: true });
  await mkdir(resolve(root, "docs/core-look-release/side/review/runtime"), {
    recursive: true,
  });
  for (const identity of ["male", "female"]) {
    const r = recipe[identity];
    const source = await bytes(
      `docs/kling-side-workspace/assets/${identity}.source.zip`,
    );
    const registration = await bytes(
      `artwork/kling-side-expansion/templates/${identity}.registration.json`,
    );
    const candidatePath = `docs/core-look-release/side/assets/${identity === "male" ? "male-shirt" : "female-blouse"}.garment.zip`;
    const candidateBytes = await bytes(candidatePath);
    const lower = await bytes(
      `docs/kling-side-expansion/assets/${identity}-${identity === "male" ? "trousers" : "skirt"}.garment.zip`,
    );
    const beforeBytes = await bytes(r.baseline);
    let after = await project.createWardrobeProject(source, registration, [
      candidateBytes,
      lower,
    ]);
    after = project.selectWardrobeGarment(after, "top", r.id);
    const bottomId = after.items.find((i) => i.manifest.slot === "bottom")
      .manifest.id;
    after = project.selectWardrobeGarment(after, "bottom", bottomId);
    let before = await project.createWardrobeProject(source, registration, [
      beforeBytes,
      lower,
    ]);
    before = project.selectWardrobeGarment(
      before,
      "top",
      before.items.find((i) => i.manifest.slot === "top").manifest.id,
    );
    before = project.selectWardrobeGarment(before, "bottom", bottomId);
    const runtime = await compositor.createWardrobeCompositor(after);
    const baseline = await compositor.createWardrobeCompositor(before);
    const changed = [];
    let untouched = 0;
    await mkdir(`/tmp/core-side-runtime/${identity}`, { recursive: true });
    const jump = new Set(after.archive.manifest.animations.jump.frames);
    for (const frame of after.archive.manifest.frames) {
      const a = runtime.renderFrame(frame.id),
        b = baseline.renderFrame(frame.id);
      const equal = Buffer.from(a.pixels).equals(Buffer.from(b.pixels));
      if (jump.has(frame.id)) {
        await writeFile(
          `/tmp/core-side-runtime/${identity}/${frame.id}-after.png`,
          png.encodeSourceRgbaPng(a),
        );
        await writeFile(
          `/tmp/core-side-runtime/${identity}/${frame.id}-before.png`,
          png.encodeSourceRgbaPng(b),
        );
      }
      assert.equal(
        equal,
        !Object.hasOwn(r.frames, String(frame.id)),
        `unexpected frame delta ${identity}/${frame.id}`,
      );
      if (equal) {
        untouched++;
        continue;
      }
      const output = resolve(
        root,
        `docs/core-look-release/side/review/runtime/${identity}-${String(frame.id).padStart(3, "0")}-after.png`,
      );
      await writeFile(output, png.encodeSourceRgbaPng(a));
      await writeFile(
        output.replace("-after.png", "-before.png"),
        png.encodeSourceRgbaPng(b),
      );
      changed.push({
        frameId: frame.id,
        rgbaSha256: sha(a.pixels),
        beforeRgbaSha256: sha(b.pixels),
      });
    }
    const saved = await project.exportWardrobeProject(after);
    const reopened = await project.importWardrobeProject(saved);
    assert.deepEqual(reopened.document.selection, after.document.selection);
    const reopenCompositor =
      await compositor.createWardrobeCompositor(reopened);
    for (const frame of after.archive.manifest.frames)
      assert.deepEqual(
        reopenCompositor.renderFrame(frame.id).pixels,
        runtime.renderFrame(frame.id).pixels,
      );
    const exported = await compositor.exportWardrobeCharacterPack(reopened, {
      name: `Core side ${identity} candidate`,
    });
    const archive = pack.readPortableCharacterPackArchive(exported);
    const images = [archive.png, ...(archive.additionalPngs ?? [])].map(
      (bytes) => png.decodeSourceRgbaPng(bytes),
    );
    for (const f of archive.manifest.frames) {
      const image = images[f.page ?? 0],
        expected = runtime.renderFrame(f.id);
      for (let y = 0; y < f.height; y++) {
        const offset = ((f.y + y) * image.width + f.x) * 4;
        assert.deepEqual(
          image.pixels.subarray(offset, offset + f.width * 4),
          expected.pixels.subarray(y * f.width * 4, (y + 1) * f.width * 4),
        );
      }
    }
    await writeFile(`/tmp/core-side-runtime/${identity}.wardrobe.zip`, saved);
    await writeFile(
      `/tmp/core-side-runtime/${identity}.character.zip`,
      exported,
    );
    const row = {
      identity,
      id: r.id,
      candidatePath,
      sha256: sha(candidateBytes),
      frames: after.archive.manifest.frames.length,
      unchangedFrames: untouched,
      changed,
      importAndProtectionPassed: true,
      saveReopenAllFramesExact: true,
      independentExportAllFramesExact: true,
      projectSha256: sha(saved),
      characterPackSha256: sha(exported),
    };
    report.items.push(row);
    console.log(JSON.stringify(row));
    reopenCompositor.dispose();
    runtime.dispose();
    baseline.dispose();
  }
  report.passed = true;
  await writeFile(
    resolve(root, "docs/core-look-release/side/runtime-report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} finally {
  await server.close();
}
