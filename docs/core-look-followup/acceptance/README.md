# Actual exported action previews

These GIFs come from the production wardrobe exporters, using the exact new garment banks and unchanged source-bound gameplay profiles. Full-frame native PNGs and SHA-stamped reports are in each look folder. GIF display size is the exporter's normal preview size, not the native asset resolution.

| Look | Run | One jump | Run → jump → run |
| --- | --- | --- | --- |
| Coral dress | [right](female-original-daily/run-right.gif) · [left](female-original-daily/run-left.gif) | [right](female-original-daily/jump-right.gif) · [left](female-original-daily/jump-left.gif) | [right](female-original-daily/run-jump-run-right.gif) · [left](female-original-daily/run-jump-run-left.gif) |
| Ivory dress | [right](female-original-wedding/run-right.gif) · [left](female-original-wedding/run-left.gif) | [right](female-original-wedding/jump-right.gif) · [left](female-original-wedding/jump-left.gif) | [right](female-original-wedding/run-jump-run-right.gif) · [left](female-original-wedding/run-jump-run-left.gif) |
| Side-view blouse | [right](female-side-daily/run-right.gif) · [left](female-side-daily/run-left.gif) | [right](female-side-daily/jump-right.gif) · [left](female-side-daily/jump-left.gif) | [right](female-side-daily/run-jump-run-right.gif) · [left](female-side-daily/run-jump-run-left.gif) |

Each folder also contains idle/walk and, where supplied by the original source, celebrate. Jump and run-jump-run play once; reload the image to watch again. The left export is checked as the exact horizontal reflection of every decoded right frame.

[Technical summary](summary.json) · [Exact input plan](../acceptance-plan.json) · [Same-frame collar before/after](../neckline/README.md)

Saved project and independent CharacterPack proof ZIPs are generated into `.review-tmp/core-look-followup/`; they are not duplicated in Git because each embeds the source archive. Their SHA and per-native-frame comparisons are recorded in each `report.json`.

```sh
node --expose-gc scripts/core-look-acceptance.mjs \
  --plan docs/core-look-followup/acceptance-plan.json \
  --out docs/core-look-followup/acceptance \
  --temporary .review-tmp/core-look-followup --reuse-valid
```

Reuse requires matching every case, asset, relevant runtime-code and profile digest plus the generated files. These checks establish export consistency, frame order and timing; they do not substitute for visual review.
