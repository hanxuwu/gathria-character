import { KLING_MOTION_CHARACTERS } from "../consumer/kling-catalog";

/** Static references publish library files without fetching them on startup. */
export const wardrobeCatalogUrl = new URL(
  "../../docs/kling-wardrobe/catalog.json",
  import.meta.url,
).href;

const bundled = import.meta.glob<string>(
  [
    "../../docs/kling-wardrobe/{garments,registration,templates}/**/*.{zip,json}",
    "../../docs/core-look-release/{male,female}/assets/*.zip",
    "../../docs/core-look-followup/neckline/assets/*.zip",
    "../../docs/core-look-continuity/neckline/assets/*.zip",
    "../../docs/kling-capsule-24/assets/**/*.zip",
    "../../docs/kling-atelier-24/assets/**/*.zip",
    "../../docs/kling-studio-32/assets/**/*.zip",
    "../../docs/kling-studio-side/assets/**/*.zip",
    // Retain the rejected first city draft for authoring evidence only.
    "!../../docs/kling-studio-32/assets/female-day/studio32-city-houndstooth-v1.zip",
    "../../docs/kling-appearance/banks/**/*.zip",
    "../../docs/kling-expression/banks/**/*.zip",
    "../../docs/kling-expression-refined/banks/**/*.zip",
  ],
  { query: "?url&no-inline", import: "default", eager: true },
);
const bundledPaths = new Map(
  Object.entries(bundled).map(([path, url]) => [
    path.replace(/^\.\.\/\.\.\//, "/"),
    url,
  ]),
);
for (const character of KLING_MOTION_CHARACTERS)
  bundledPaths.set(
    `/docs/kling-motion/exports/${character.id}.character.zip`,
    character.packUrl,
  );

/** Keep development URLs stable for authoring and browser-fixture interception. */
export function wardrobeAssetUrl(path: string): string {
  if (import.meta.env.DEV) return path;
  return bundledPaths.get(path) ?? path;
}
