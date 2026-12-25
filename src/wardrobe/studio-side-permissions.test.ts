import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import authored from "../../artwork/kling-studio-side/female-neckline-cloth-v1.json";
import {
  assertNecklinePermissionProfile,
  necklinePermissionProfileSha256,
  STUDIO_SIDE_NECKLINE_PERMISSION_SHA256,
} from "./neckline-permissions";
import { type WardrobeRegistration } from "./contract";
const bytes = readFileSync(
  new URL(
    "../../artwork/kling-side-expansion/templates/female.registration.json",
    import.meta.url,
  ),
);
const registration = JSON.parse(bytes.toString()) as WardrobeRegistration;
const sha = (input: Uint8Array) =>
  createHash("sha256").update(input).digest("hex");
describe("Studio side cloth permissions", () => {
  it("pins the exact side-source cloth review independently of old profiles", () => {
    const file = readFileSync(
      new URL(
        "../../artwork/kling-studio-side/female-neckline-cloth-v1.json",
        import.meta.url,
      ),
    );
    expect(sha(file)).toBe(STUDIO_SIDE_NECKLINE_PERMISSION_SHA256);
    expect(necklinePermissionProfileSha256(authored.id)).toBe(sha(file));
    expect(
      assertNecklinePermissionProfile(authored.id, registration, sha(bytes)),
    ).toBe(authored.id);
  });
  it("rejects another source, registration, or native frame size", () => {
    expect(() =>
      assertNecklinePermissionProfile(
        authored.id,
        { ...registration, sourceSha256: "0".repeat(64) },
        sha(bytes),
      ),
    ).toThrow("exact approved source");
    expect(() =>
      assertNecklinePermissionProfile(
        authored.id,
        registration,
        "0".repeat(64),
      ),
    ).toThrow("exact approved source");
    expect(() =>
      assertNecklinePermissionProfile(
        authored.id,
        { ...registration, frameWidth: 704 },
        sha(bytes),
      ),
    ).toThrow("exact approved source");
  });
});
