import { Inflate } from "pako/browser";

const INPUT_CHUNK_BYTES = 1024;
const OUTPUT_CHUNK_BYTES = 32 * 1024;

/** Inflate one ZIP DEFLATE entry after its archive policy has bounded size.
 * Fixed output blocks avoid repeatedly growing streaming buffers for large
 * PNG entries. The caller still validates ZIP headers and the returned CRC.
 * No input bytes are modified and no output may exceed the declared size.
 */
export function inflateRawBounded(
  compressed: Uint8Array,
  expectedSize: number,
): Uint8Array {
  // ZIP32 stores entry sizes as unsigned 32-bit values. Per-format limits are
  // checked by the archive reader before this allocation, just as before.
  if (
    !Number.isInteger(expectedSize) ||
    expectedSize < 1 ||
    expectedSize > 0xffffffff ||
    !compressed.length
  )
    throw Error("Invalid bounded DEFLATE input or declared size.");

  const output = new Uint8Array(expectedSize);
  let written = 0;
  const inflater = new Inflate({
    raw: true,
    chunkSize: Math.min(OUTPUT_CHUNK_BYTES, expectedSize + 1),
  });
  let stream: Parameters<Inflate["onStart"]>[0] | undefined;
  inflater.onStart = (state) => {
    stream = state;
  };
  inflater.onData = (chunk) => {
    if (written + chunk.length > output.length)
      throw Error("DEFLATE output exceeds its declared size.");
    output.set(chunk, written);
    written += chunk.length;
  };
  for (
    let offset = 0;
    offset < compressed.length;
    offset += INPUT_CHUNK_BYTES
  ) {
    if (
      inflater.ended ||
      !inflater.push(
        compressed.subarray(offset, offset + INPUT_CHUNK_BYTES),
        false,
      ) ||
      stream?.avail_in
    )
      throw Error("Invalid or trailing DEFLATE data.");
  }
  if (!inflater.ended) inflater.push(new Uint8Array(), true);
  if (!inflater.ended || inflater.err || written !== expectedSize)
    throw Error("Incomplete DEFLATE stream or mismatched declared size.");
  return output;
}
