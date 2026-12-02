/** Configurable styled, actually rendered outfits per fixed grid; display-only scaling.
 * Each real action keeps its source-bound frames and native cadence. The grid is
 * an action showcase with explicit cuts, not evidence of new gameplay blending.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import gifenc from "gifenc";
import { parseGIF, decompressFrame } from "gifuct-js";

export async function presentCollection({
  collection,
  formatPrefix,
  producer,
  groupSize = 8,
  columns = 4,
}) {
  assert(Number.isInteger(groupSize) && groupSize >= 1 && groupSize <= 16);
  assert(Number.isInteger(columns) && columns >= 1 && columns <= groupSize);
  const gridRows = Math.ceil(groupSize / columns);
  assert(/^kling-[a-z0-9-]+$/.test(collection), "Invalid collection path");
  const { GIFEncoder, quantize, applyPalette } = gifenc;
  const root = resolve(fileURLToPath(new URL("../../", import.meta.url)));
  const { values } = parseArgs({ options: { group: { type: "string" } } });
  const group = values.group;
  assert(
    ["male-day", "male-evening", "female-day", "female-evening"].includes(
      group,
    ),
  );
  const local = (path) => {
    const result = resolve(root, path.replace(/^\//, ""));
    assert(result.startsWith(root + sep));
    return result;
  };
  const relative = (path) =>
    path.startsWith(root + sep) ? path.slice(root.length + 1) : path;
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const getJson = async (path) =>
    JSON.parse(await readFile(local(path), "utf8"));
  const acceptanceFolder = `docs/${collection}/acceptance/${group}`;
  const summaryPath = `${acceptanceFolder}/summary.json`;
  const output = local(`docs/${collection}/review`);
  await mkdir(output, { recursive: true });
  const presentationPath = resolve(output, `${group}-presentation.json`);
  await writeFile(
    presentationPath,
    JSON.stringify(
      {
        format: `${formatPrefix}-outfit-review-grid`,
        version: 2,
        group,
        groupSize,
        passed: false,
        startedAt: new Date().toISOString(),
        currentReleaseInputsAndCodeRevalidated: false,
      },
      null,
      2,
    ) + "\n",
  );
  const summary = await getJson(summaryPath);
  assert(
    summary.completeGroup &&
      summary.allTechnicalChecksPassed &&
      summary.cases === groupSize,
  );
  const currentDigests = new Map();
  const currentSha = (path) => {
    const key = local(path);
    if (!currentDigests.has(key))
      currentDigests.set(key, readFile(key).then(sha));
    return currentDigests.get(key);
  };
  const producerSha256 = await currentSha(producer);
  const engine = relative(fileURLToPath(import.meta.url));
  const engineSha256 = await currentSha(engine);
  const summarySha256 = await currentSha(summaryPath);
  assert.equal(
    await currentSha(summary.releasePath),
    summary.releaseSha256,
    "Release changed since acceptance",
  );
  const release = await getJson(summary.releasePath);
  assert.equal(release.group, group);
  assert.deepEqual(
    summary.records.map((row) => row.id),
    release.items.map((row) => row.id),
  );
  const reports = await Promise.all(
    summary.records.map((row) => getJson(`${acceptanceFolder}/${row.report}`)),
  );
  const reportDigests = await Promise.all(
    summary.records.map(async (row) =>
      sha(await readFile(local(`${acceptanceFolder}/${row.report}`))),
    ),
  );
  assert(reports.every((row) => row.passed && row.group === group));
  for (let index = 0; index < reports.length; index++) {
    const report = reports[index],
      record = summary.records[index],
      item = release.items[index];
    assert.equal(report.id, record.id);
    assert.equal(
      report.inputSignature,
      record.inputSignature,
      `${record.id}: summary signature differs`,
    );
    assert.equal(report.character, release.character);
    assert.equal(report.sourceTemplate, item.sourceTemplate);
    assert.deepEqual(report.preset, item.preset);
    assert.deepEqual(report.codeSha256, summary.codeSha256);
    for (const [path, digest] of Object.entries({
      ...report.codeSha256,
      ...report.inputsSha256,
    }))
      assert.equal(
        await currentSha(path),
        digest,
        `${record.id}: stale input/code ${path}`,
      );
  }
  for (const row of reports.slice(1))
    assert.deepEqual(row.actions, reports[0].actions);
  const server = await createServer({
    root,
    appType: "custom",
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  const matte = [238, 233, 223, 255],
    ink = [53, 61, 60, 255];
  // Fixed labels stay outside character pixels and do not depend on browser fonts.
  const alphabet = {
    A: "010101111101101",
    B: "110101110101110",
    C: "111100100100111",
    D: "110101101101110",
    E: "111100110100111",
    F: "111100110100100",
    G: "111100101101111",
    H: "101101111101101",
    I: "111010010010111",
    J: "001001001101111",
    K: "101101110101101",
    L: "100100100100111",
    M: "101111111101101",
    N: "101111111111101",
    O: "111101101101111",
    P: "110101110100100",
    Q: "111101101111001",
    R: "110101110101101",
    S: "111100111001111",
    T: "111010010010010",
    U: "101101101101111",
    V: "101101101101010",
    W: "101101111111101",
    X: "101101010101101",
    Y: "101101010010010",
    Z: "111001010100111",
    0: "111101101101111",
    1: "010110010010111",
    2: "110001010100111",
    3: "110001010001110",
    4: "101101111001001",
    5: "111100110001110",
    6: "011100111101111",
    7: "111001010010010",
    8: "111101111101111",
    9: "111101111001110",
    "-": "000000111000000",
    ":": "000010000010000",
    " ": "000000000000000",
  };
  const labelHeight = 20,
    topHeight = 24,
    gap = 8;
  const leftAnchor = Math.max(...reports.map((row) => row.anchor.x));
  const aboveAnchor = Math.max(...reports.map((row) => row.anchor.y));
  const rightExtent = Math.max(
    ...reports.map((row) => row.styledFrameSize.width - row.anchor.x),
  );
  const belowExtent = Math.max(
    ...reports.map((row) => row.styledFrameSize.height - row.anchor.y),
  );
  const cellWidth = Math.ceil((leftAnchor + rightExtent) / 4);
  const cellHeight = Math.ceil((aboveAnchor + belowExtent) / 4);
  const width = cellWidth * columns + gap * (columns - 1),
    height =
      topHeight + (cellHeight + labelHeight) * gridRows + gap * (gridRows - 1);
  assert(width * height < 800000, "Review grid unexpectedly large");
  const rectangles = reports.map((row, index) => ({
    cellX: (index % columns) * (cellWidth + gap),
    cellY:
      topHeight +
      Math.floor(index / columns) * (cellHeight + labelHeight + gap),
    imageOffsetX: Math.floor((leftAnchor - row.anchor.x) / 4),
    imageOffsetY: Math.floor((aboveAnchor - row.anchor.y) / 4),
  }));
  const order = ["idle", "walk", "run", "jump", "celebrate"];
  const sequence = [];
  let elapsed = 0;
  for (const action of order) {
    const clip = reports[0].actions[action];
    assert(clip);
    // Replaying two complete native cycles makes short loops inspectable without
    // slowing their clock. Jump is shown exactly once and never marked looping.
    const cycles = clip.loop ? 2 : 1;
    for (let cycle = 0; cycle < cycles; cycle++) {
      for (const frameId of clip.frames) {
        const before = Math.round(elapsed / 10);
        elapsed += 1000 / clip.fps;
        const delay = (Math.round(elapsed / 10) - before) * 10;
        sequence.push({
          action,
          cycle,
          frameId,
          nativeFps: clip.fps,
          encodedDurationMs: delay,
        });
      }
    }
  }
  assert.equal(
    sequence.filter((row) => row.action === "jump").length,
    reports[0].actions.jump.frames.length,
  );
  assert(sequence.every((row) => row.encodedDurationMs >= 20));
  const maps = reports.map(
    (row) => new Map(row.compactFrames.map((frame) => [frame.frameId, frame])),
  );

  try {
    const { decodeSourceRgbaPng, encodeSourceRgbaPng } =
      await server.ssrLoadModule("/src/core/baked-source.ts");
    const cache = new Map();
    async function compact(index, frameId) {
      const key = `${index}:${frameId}`;
      if (cache.has(key)) {
        const image = cache.get(key);
        cache.delete(key);
        cache.set(key, image);
        return image;
      }
      const record = maps[index].get(frameId);
      assert(record);
      const bytes = await readFile(local(record.file));
      assert.equal(sha(bytes), record.sha256);
      const image = decodeSourceRgbaPng(bytes);
      cache.set(key, image);
      while (cache.size > 24) cache.delete(cache.keys().next().value);
      return image;
    }
    function text(pixels, label, x, y, maxWidth, scale = 1) {
      for (let i = 0; i < label.length; i++) {
        const glyph = alphabet[label[i].toUpperCase()] ?? alphabet[" "];
        for (let gy = 0; gy < 5; gy++)
          for (let gx = 0; gx < 3; gx++) {
            if (glyph[gy * 3 + gx] !== "1") continue;
            for (let dy = 0; dy < scale; dy++)
              for (let dx = 0; dx < scale; dx++) {
                const px = x + (i * 4 + gx) * scale + dx,
                  py = y + gy * scale + dy;
                if (px < x + maxWidth && px < width && py < height)
                  pixels.set(ink, (py * width + px) * 4);
              }
          }
      }
    }
    async function compose(position) {
      const pixels = new Uint8Array(width * height * 4);
      for (let i = 0; i < pixels.length; i += 4) pixels.set(matte, i);
      text(
        pixels,
        `${group.toUpperCase()} - ${position.action.toUpperCase()}`,
        6,
        6,
        width - 12,
        2,
      );
      for (let i = 0; i < reports.length; i++) {
        const rect = rectangles[i],
          image = await compact(i, position.frameId);
        const label = `${i + 1} ${reports[i].name}`.toUpperCase();
        text(pixels, label, rect.cellX + 5, rect.cellY + 6, cellWidth - 10);
        const x = rect.cellX + rect.imageOffsetX,
          y = rect.cellY + labelHeight + rect.imageOffsetY;
        assert(rect.imageOffsetX >= 0 && rect.imageOffsetY >= 0);
        assert(
          rect.imageOffsetX + image.width <= cellWidth &&
            rect.imageOffsetY + image.height <= cellHeight,
        );
        for (let row = 0; row < image.height; row++)
          pixels.set(
            image.pixels.subarray(
              row * image.width * 4,
              (row + 1) * image.width * 4,
            ),
            ((y + row) * width + x) * 4,
          );
      }
      return { width, height, pixels, colorChunks: [] };
    }
    // One bounded sample from all configured looks and all positions produces one shared
    // palette; skin and cloth colors do not quantize independently per frame.
    const samples = [],
      stride = Math.max(
        1,
        Math.ceil((width * height * sequence.length) / 262144),
      );
    for (const position of sequence) {
      const frame = await compose(position),
        part = new Uint8Array(Math.ceil((width * height) / stride) * 4);
      let at = 0;
      for (let p = 0; p < width * height; p += stride) {
        part.set(frame.pixels.subarray(p * 4, p * 4 + 4), at);
        at += 4;
      }
      samples.push(part.subarray(0, at));
    }
    const sample = new Uint8Array(
      samples.reduce((n, part) => n + part.length, 0),
    );
    let at = 0;
    for (const part of samples) {
      sample.set(part, at);
      at += part.length;
    }
    const palette = quantize(sample, 256),
      right = GIFEncoder(),
      left = GIFEncoder();
    let overview;
    for (let index = 0; index < sequence.length; index++) {
      const position = sequence[index],
        frame = await compose(position);
      if (!overview) overview = encodeSourceRgbaPng(frame);
      const indices = applyPalette(frame.pixels, palette),
        mirrored = indices.slice();
      for (const rect of rectangles) {
        for (
          let y = rect.cellY + labelHeight;
          y < rect.cellY + labelHeight + cellHeight;
          y++
        )
          for (let x = 0; x < Math.floor(cellWidth / 2); x++) {
            const a = y * width + rect.cellX + x,
              b = y * width + rect.cellX + cellWidth - 1 - x;
            [mirrored[a], mirrored[b]] = [mirrored[b], mirrored[a]];
          }
      }
      const options = {
        ...(index === 0 ? { palette } : {}),
        delay: position.encodedDurationMs,
        repeat: -1,
        dispose: 1,
      };
      right.writeFrame(indices, width, height, options);
      left.writeFrame(mirrored, width, height, options);
    }
    right.finish();
    left.finish();
    const rightBytes = right.bytes(),
      leftBytes = left.bytes();
    const rightParsed = parseGIF(
      rightBytes.buffer.slice(
        rightBytes.byteOffset,
        rightBytes.byteOffset + rightBytes.byteLength,
      ),
    );
    const leftParsed = parseGIF(
      leftBytes.buffer.slice(
        leftBytes.byteOffset,
        leftBytes.byteOffset + leftBytes.byteLength,
      ),
    );
    const rFrames = rightParsed.frames.filter((frame) => frame.image),
      lFrames = leftParsed.frames.filter((frame) => frame.image);
    assert.equal(rFrames.length, sequence.length);
    assert.equal(lFrames.length, sequence.length);
    assert(
      !Buffer.from(rightBytes).includes(Buffer.from("NETSCAPE2.0")) &&
        !Buffer.from(leftBytes).includes(Buffer.from("NETSCAPE2.0")),
    );
    const mirrorX = new Int32Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) mirrorX[y * width + x] = x;
    for (const rect of rectangles)
      for (
        let y = rect.cellY + labelHeight;
        y < rect.cellY + labelHeight + cellHeight;
        y++
      )
        for (let x = 0; x < cellWidth; x++)
          mirrorX[y * width + rect.cellX + x] = rect.cellX + cellWidth - 1 - x;
    for (let index = 0; index < sequence.length; index++) {
      const r = decompressFrame(rFrames[index], rightParsed.gct, true),
        l = decompressFrame(lFrames[index], leftParsed.gct, true);
      assert.deepEqual(r.dims, { top: 0, left: 0, width, height });
      assert.deepEqual(l.dims, r.dims);
      assert.equal(r.delay, sequence[index].encodedDurationMs);
      assert.equal(l.delay, r.delay);
      for (let p = 0; p < width * height; p++) {
        const target = (Math.floor(p / width) * width + mirrorX[p]) * 4;
        for (let channel = 0; channel < 4; channel++)
          if (r.patch[p * 4 + channel] !== l.patch[target + channel])
            assert.fail(
              `GIF panel reflection differs at frame ${index}, pixel ${p}`,
            );
      }
    }
    const artifacts = [];
    for (const [suffix, bytes] of [
      ["all-actions-right.gif", rightBytes],
      ["all-actions-left.gif", leftBytes],
      ["standing.png", overview],
    ]) {
      const file = resolve(output, `${group}-${suffix}`);
      await writeFile(file, bytes);
      artifacts.push({
        file: relative(file),
        bytes: bytes.length,
        sha256: sha(bytes),
      });
    }
    const report = {
      format: `${formatPrefix}-outfit-review-grid`,
      version: 2,
      passed: true,
      group,
      groupSize,
      columns,
      rows: gridRows,
      producer,
      producerSha256,
      engine,
      engineSha256,
      summaryFile: summaryPath,
      summarySha256,
      currentReleaseInputsAndCodeRevalidated: true,
      method:
        "Actual accepted production compositor frames with explicitly recorded existing hair/expression. Constant 1/4 box display scale, source-anchor alignment per look fixed across all poses. All panels retain their order and readable labels when mirrored. Native PNG/CharacterPack files are not rescaled. Each looping action plays two complete native cycles; jump once. Hard action cuts are a showcase, not gameplay transition simulation.",
      width,
      height,
      cellWidth,
      cellHeight,
      matte,
      displayScale: 0.25,
      loop: false,
      sourceNativeTimingRetained: true,
      decodedEveryFrameTimingExact: true,
      decodedLeftRightPanelReflectionExact: true,
      palette: {
        colors: palette.length,
        sharedAcrossAllFramesAndDirections: true,
      },
      sequence,
      encodedDurationMs: sequence.reduce(
        (n, row) => n + row.encodedDurationMs,
        0,
      ),
      looks: reports.map((row, index) => ({
        number: index + 1,
        id: row.id,
        name: row.name,
        cnName: row.cnName,
        preset: row.preset,
        appearance: row.appearance,
        anchor: row.anchor,
        nativeFrameSize: row.styledFrameSize,
        placement: rectangles[index],
        acceptanceReport: `${acceptanceFolder}/${row.id}/report.json`,
        acceptanceReportSha256: reportDigests[index],
        inputSignature: row.inputSignature,
      })),
      artifacts,
      visualAcceptance:
        "Review these actual images separately. Export parity does not prove seam-free clothes or all possible appearance combinations.",
    };
    for (const [path, expected] of currentDigests)
      assert.equal(
        sha(await readFile(path)),
        await expected,
        `Input or producer changed during presentation: ${path}`,
      );
    await writeFile(presentationPath, JSON.stringify(report, null, 2) + "\n");
    console.log(
      JSON.stringify({
        group,
        looks: reports.length,
        frames: sequence.length,
        width,
        height,
        gifs: 2,
        allTimingAndMirrorChecksPassed: true,
      }),
    );
  } finally {
    await server.close();
  }
}
