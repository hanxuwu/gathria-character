#!/usr/bin/env node
import { verifyCollection } from "./lib/kling-collection-verify-v2.mjs";

await verifyCollection({
  collection: "kling-studio-32",
  idPrefix: "studio32-",
  formatPrefix: "gathria-studio",
  producer: "scripts/verify-kling-studio-32.mjs",
  groupSize: 8,
});
