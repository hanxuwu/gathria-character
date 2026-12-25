#!/usr/bin/env node
import { verifyCollection } from "./lib/kling-collection-verify.mjs";

await verifyCollection({
  collection: "kling-atelier-24",
  idPrefix: "atelier24-",
  formatPrefix: "gathria-atelier",
  producer: "scripts/verify-kling-atelier-24.mjs",
});
