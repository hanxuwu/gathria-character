import { readFileSync } from "node:fs";
import { constants, deflateRawSync, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { inflateRawBounded } from "./bounded-inflate";

const payload = Uint8Array.from(
  { length: 150_000 },
  (_, index) => ((index * 17) ^ (index >>> 7)) & 255,
);

function sameBytes(actual: Uint8Array, expected: Uint8Array) {
  expect(actual.byteLength).toBe(expected.byteLength);
  expect(Buffer.from(actual).equals(Buffer.from(expected))).toBe(true);
}

/** A single final, byte-aligned raw DEFLATE stored block. Its five-byte
 * header makes it possible to place the stream end exactly on an input edge. */
function storedBlock(data: Uint8Array): Uint8Array {
  if (data.length > 0xffff) throw Error("Stored fixture is too large");
  const bytes = new Uint8Array(5 + data.length);
  bytes[0] = 1;
  const view = new DataView(bytes.buffer);
  view.setUint16(1, data.length, true);
  view.setUint16(3, data.length ^ 0xffff, true);
  bytes.set(data, 5);
  return bytes;
}

/** Inspect the shipped ZIP directory independently of the production reader;
 * the reference decompressor receives the same raw compressed PNG entry. */
function shippedPngEntry() {
  const bytes = readFileSync(
    new URL(
      "../../docs/core-look-release/side/assets/male-shirt.garment.zip",
      import.meta.url,
    ),
  );
  let end = bytes.length - 22;
  while (
    end >= Math.max(0, bytes.length - 65557) &&
    bytes.readUInt32LE(end) !== 0x06054b50
  )
    end--;
  if (end < 0) throw Error("Missing shipped ZIP directory");
  let offset = bytes.readUInt32LE(end + 16);
  const count = bytes.readUInt16LE(end + 10);
  for (let index = 0; index < count; index++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50)
      throw Error("Invalid shipped ZIP directory");
    const nameLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString("utf8", offset + 46, offset + 46 + nameLength);
    if (name === "patches-0.png") {
      expect(bytes.readUInt16LE(offset + 10)).toBe(8);
      const local = bytes.readUInt32LE(offset + 42);
      expect(bytes.readUInt32LE(local)).toBe(0x04034b50);
      const start =
        local +
        30 +
        bytes.readUInt16LE(local + 26) +
        bytes.readUInt16LE(local + 28);
      return {
        compressed: bytes.subarray(
          start,
          start + bytes.readUInt32LE(offset + 20),
        ),
        size: bytes.readUInt32LE(offset + 24),
      };
    }
    offset +=
      46 +
      nameLength +
      bytes.readUInt16LE(offset + 30) +
      bytes.readUInt16LE(offset + 32);
  }
  throw Error("Missing shipped PNG entry");
}

describe("bounded raw DEFLATE", () => {
  it.each([
    { name: "stored", options: { level: 0 }, blockType: 0 },
    {
      name: "fixed Huffman",
      options: { strategy: constants.Z_FIXED },
      blockType: 1,
    },
    { name: "dynamic Huffman", options: { level: 6 }, blockType: 2 },
  ])(
    "matches native zlib for $name blocks across input/output chunks",
    ({ options, blockType }) => {
      const compressed = deflateRawSync(payload, options);
      // Ensure each intended coding mode is actually represented by the fixture.
      expect((compressed[0] >>> 1) & 3).toBe(blockType);
      expect(compressed.length).toBeGreaterThan(1024);
      const before = Uint8Array.from(compressed);
      const output = inflateRawBounded(compressed, payload.length);
      sameBytes(output, payload);
      sameBytes(output, inflateRawSync(compressed));
      sameBytes(compressed, before);
      expect(output.buffer).not.toBe(compressed.buffer);
    },
  );

  it("preserves a real shipped PNG entry byte for byte without changing its ZIP view", () => {
    const { compressed, size } = shippedPngEntry();
    expect(compressed.byteOffset).toBeGreaterThan(0);
    const before = Uint8Array.from(compressed);
    const reference = inflateRawSync(compressed);
    const output = inflateRawBounded(compressed, size);
    sameBytes(output, reference);
    sameBytes(
      output.subarray(0, 8),
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    );
    output[0] ^= 255;
    sameBytes(compressed, before);
    sameBytes(inflateRawBounded(compressed, size), reference);
  });

  it("accepts a stream ending exactly at the 1 KiB input edge", () => {
    const data = payload.subarray(0, 1019);
    const compressed = storedBlock(data);
    expect(compressed.length).toBe(1024);
    sameBytes(
      inflateRawBounded(compressed, data.length),
      inflateRawSync(compressed),
    );
  });

  it("rejects trailing bytes in the same input block even when output size matches", () => {
    const data = Uint8Array.of(9, 8, 7, 6);
    const compressed = deflateRawSync(data);
    const trailing = Buffer.concat([compressed, Buffer.from([0, 1, 2])]);
    expect(trailing.length).toBeLessThan(1024);
    expect(() => inflateRawBounded(trailing, data.length)).toThrow();
  });

  it("rejects trailing bytes in a later input block after an exact stream boundary", () => {
    const data = payload.subarray(0, 1019);
    const trailing = Buffer.concat([storedBlock(data), Buffer.from([0])]);
    expect(trailing.length).toBe(1025);
    expect(() => inflateRawBounded(trailing, data.length)).toThrow();
  });

  it("rejects concatenated streams instead of silently accepting the first", () => {
    const first = Uint8Array.of(1, 3, 5, 7);
    const combined = Buffer.concat([
      deflateRawSync(first),
      deflateRawSync(Uint8Array.of(2, 4, 6, 8)),
    ]);
    expect(() => inflateRawBounded(combined, first.length)).toThrow();
  });

  it.each(["header", "middle", "final byte"] as const)(
    "rejects a stream truncated at its %s",
    (location) => {
      const compressed = deflateRawSync(payload);
      const length =
        location === "header"
          ? 1
          : location === "middle"
            ? Math.floor(compressed.length / 2)
            : compressed.length - 1;
      expect(() =>
        inflateRawBounded(compressed.subarray(0, length), payload.length),
      ).toThrow();
    },
  );

  it("rejects an invalid stored-block complement", () => {
    const compressed = storedBlock(Uint8Array.of(42));
    compressed[3] ^= 1;
    expect(() => inflateRawBounded(compressed, 1)).toThrow();
  });

  it("rejects a reserved DEFLATE block type", () => {
    expect(() => inflateRawBounded(Uint8Array.of(7), 1)).toThrow();
  });

  it("rejects empty compressed input", () => {
    expect(() => inflateRawBounded(new Uint8Array(), 1)).toThrow();
  });

  it("rejects expansion beyond the declared output budget", () => {
    const compressed = deflateRawSync(new Uint8Array(2 * 1024 * 1024).fill(42));
    expect(() => inflateRawBounded(compressed, 4096)).toThrow();
  });

  it("rejects a complete stream shorter than its declared output", () => {
    const compressed = deflateRawSync(Uint8Array.of(11, 22, 33));
    expect(() => inflateRawBounded(compressed, 4)).toThrow();
  });

  it.each([0, -1, 1.5, NaN, Infinity, 2 ** 32])(
    "rejects an unsupported ZIP output size %s before allocation",
    (size) => {
      expect(() =>
        inflateRawBounded(deflateRawSync(Uint8Array.of(1)), size),
      ).toThrow();
    },
  );

  it("retains the ZIP readers' rejection of a declared empty entry", () => {
    const emptyStream = deflateRawSync(new Uint8Array());
    expect(inflateRawSync(emptyStream)).toHaveLength(0);
    expect(() => inflateRawBounded(emptyStream, 0)).toThrow();
  });
});
