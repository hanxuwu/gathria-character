#!/usr/bin/env node
import { presentCollection } from "./lib/kling-collection-present-v2.mjs";

await presentCollection({
  collection: "kling-studio-32",
  formatPrefix: "gathria-studio",
  producer: "scripts/present-kling-studio-32.mjs",
  groupSize: 8,
  columns: 4,
});
