#!/usr/bin/env node
import { presentCollection } from "./lib/kling-collection-present.mjs";

await presentCollection({
  collection: "kling-atelier-24",
  formatPrefix: "gathria-atelier",
  producer: "scripts/present-kling-atelier-24.mjs",
});
