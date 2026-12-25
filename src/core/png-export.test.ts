import { inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { crc32 } from "./bounded-archive";
import {
  decodeSourceRgbaPng,
  encodeSourceRgbaPng,
  encodeSourceRgbaPngAsync,
  encodeSourceRgbaPngOptimizedAsync,
  type RgbaPng,
} from "./baked-source";

/** Actual padded appearance-frame pixels that produced an invalid backwards
 * deflate distance in the previous streaming encoder. */
function paddedAppearance(size = 8): RgbaPng {
  const tile = new Uint8Array(8 * 8 * 4);
  for (let y = 2; y < 8; y++)
    for (let x = 1; x < 7; x++) tile.set([80, 100, 120, 255], (y * 8 + x) * 4);
  tile.set([200, 120, 50, 128], (1 * 8 + 3) * 4);
  tile.set([239, 173, 117, 31], (2 * 8 + 2) * 4);
  tile.set([12, 67, 89, 180], (4 * 8 + 2) * 4);
  tile.set([0, 0, 0, 0], (4 * 8 + 3) * 4);
  tile.set([91, 37, 151, 255], (5 * 8 + 2) * 4);
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = ((y % 8) * 8 + (x % 8)) * 4;
      pixels.set(tile.subarray(at, at + 4), (y * size + x) * 4);
    }
  return { width: size, height: size, pixels, colorChunks: [] };
}

function independentlyInflate(png: Uint8Array): Buffer {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks: Uint8Array[] = [];
  for (let offset = 8; offset < png.length; ) {
    const length = view.getUint32(offset);
    if (
      new TextDecoder().decode(png.subarray(offset + 4, offset + 8)) === "IDAT"
    )
      chunks.push(png.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  return inflateSync(Buffer.concat(chunks));
}

describe("transparent appearance PNG export", () => {
  it.each([
    ["standard", encodeSourceRgbaPngAsync],
    ["optimized", encodeSourceRgbaPngOptimizedAsync],
  ] as const)(
    "cancels %s encoding at row yields without changing input",
    async (_name, encode) => {
      const image = paddedAppearance(256);
      const pixels = image.pixels.slice();
      const controller = new AbortController();
      const pending = encode(image, { signal: controller.signal });
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      await expect(
        encode(image, { signal: controller.signal }),
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(Buffer.from(image.pixels).equals(Buffer.from(pixels))).toBe(true);
      expect(
        Buffer.from(decodeSourceRgbaPng(await encode(image)).pixels).equals(
          Buffer.from(pixels),
        ),
      ).toBe(true);
    },
  );
  it("encodes the actual sparse RGBA regression without invalid deflate distances", () => {
    const image = paddedAppearance();
    const png = encodeSourceRgbaPng(image);
    expect(independentlyInflate(png)).toHaveLength((8 * 4 + 1) * 8);
    expect(decodeSourceRgbaPng(png, image).pixels).toEqual(image.pixels);
  });

  it("streams a larger repeated padded atlas through sync and yielding encoders losslessly", async () => {
    const image = paddedAppearance(512);
    const sync = encodeSourceRgbaPng(image);
    const async = await encodeSourceRgbaPngAsync(image);
    expect(Buffer.from(async).equals(Buffer.from(sync))).toBe(true);
    // Captured before introducing opt-in adaptive compression. Default exports
    // must keep their exact established Up/level-6 representation.
    expect(createHash("sha256").update(sync).digest("hex")).toBe(
      "ad06f4a5474c274d5b9cdcbdc518f242fe956d613e7b61adc9dfefbcdf9c7419",
    );
    expect(independentlyInflate(async)).toHaveLength((512 * 4 + 1) * 512);
    expect(
      Buffer.from(decodeSourceRgbaPng(async, image).pixels).equals(
        Buffer.from(image.pixels),
      ),
    ).toBe(true);
  });

  it("adaptively filters raw RGBA, preserving hidden RGB and color chunks losslessly", async () => {
    const width = 64,
      height = 192,
      pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const step = Math.floor(y / 2);
        pixels.set(
          [
            (x * 7 + step * 13) & 255,
            (x * 5 + step * 11) & 255,
            (x * 3 + step * 17) & 255,
            (x * 2 + step * 9) & 255,
          ],
          (y * width + x) * 4,
        );
      }
    pixels.set([249, 33, 187, 0], 0);
    const srgb = new Uint8Array(13);
    const view = new DataView(srgb.buffer);
    view.setUint32(0, 1);
    srgb.set(new TextEncoder().encode("sRGB"), 4);
    view.setUint32(9, crc32(srgb.subarray(4, 9)));
    const image = { width, height, pixels, colorChunks: [srgb] },
      originalPixels = pixels.slice(),
      originalChunks = srgb.slice();
    let yielded = false;
    setTimeout(() => {
      yielded = true;
    }, 0);
    const png = await encodeSourceRgbaPngOptimizedAsync(image),
      decoded = decodeSourceRgbaPng(png, image),
      scan = independentlyInflate(png);
    expect(yielded).toBe(true);
    expect(decoded.pixels).toEqual(originalPixels);
    expect(decoded.colorChunks).toEqual([originalChunks]);
    expect(image.pixels).toEqual(originalPixels);
    expect(image.colorChunks).toEqual([originalChunks]);
    expect(Array.from(decoded.pixels.slice(0, 4))).toEqual([249, 33, 187, 0]);
    expect(scan).toHaveLength((width * 4 + 1) * height);
    const filters = new Set(
      Array.from({ length: height }, (_, y) => scan[y * (width * 4 + 1)]),
    );
    expect([...filters].sort()).toEqual([1, 2, 4]);
  });

  it("handles single-pixel rows and sparse transparent atlas gaps without conversion", async () => {
    const image: RgbaPng = {
      width: 1,
      height: 5,
      pixels: new Uint8Array([
        255, 1, 254, 0, 254, 255, 1, 1, 1, 254, 255, 127, 0, 128, 255, 254, 255,
        255, 0, 255,
      ]),
      colorChunks: [],
    };
    const png = await encodeSourceRgbaPngOptimizedAsync(image);
    expect(decodeSourceRgbaPng(png)).toEqual(image);
    const sparse = paddedAppearance(256),
      sparsePng = await encodeSourceRgbaPngOptimizedAsync(sparse);
    expect(decodeSourceRgbaPng(sparsePng)).toEqual(sparse);
  });

  it.each([
    { width: 0, height: 1, length: 0 },
    { width: 8193, height: 1, length: 4 },
    { width: 1, height: 8193, length: 4 },
    { width: 1.5, height: 1, length: 6 },
    { width: 2, height: 2, length: 15 },
  ])(
    "keeps the existing dimension and exact buffer bounds: %j",
    async (shape) => {
      await expect(
        encodeSourceRgbaPngOptimizedAsync({
          width: shape.width,
          height: shape.height,
          pixels: new Uint8Array(shape.length),
          colorChunks: [],
        }),
      ).rejects.toThrow("Invalid RGBA atlas dimensions");
    },
  );
});
