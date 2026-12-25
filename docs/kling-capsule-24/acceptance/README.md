# Capsule acceptance procedure

Each final group is read from its frozen `release.json`; its six garment IDs and archive hashes must be explicit. Run the verifier only after the group's prototype artwork has been accepted. An unfinished collection is not treated as a passed collection.

The final [collection summary](collection-summary.json) records 24 accepted looks and 2,208 unique source poses, with every current release, source/input, code fingerprint and proof artifact rehashed. Counts cover 12 male looks × 88 poses and 12 female looks × 96 poses.

```sh
node --expose-gc scripts/verify-kling-capsule-24.mjs --group male-day --reuse-valid
node --expose-gc scripts/present-kling-capsule-24.mjs --group male-day
python scripts/present-kling-capsule-24-overviews.py --character both
```

The other group IDs are `male-evening`, `female-day` and `female-evening`. A verifier run can use `--items <id>,<id>` to check a frozen subset; that produces a partial summary. The regular complete run with `--reuse-valid` then verifies and reuses exact input/code/artifact matches only, adding missing cases. A six-look grid requires the complete six-case summary.

The optional overview command runs after both groups for each character are accepted. It places the twelve actual styled idle PNGs at their full native 1× resolution in a four-by-three board, aligned to a shared exported anchor. Chinese labels remain outside character pixels. The resulting male and female PNGs can be downloaded and enlarged to inspect collars and patterns; accompanying JSON records every input PNG hash and integer placement. The overview uses the installed Noto CJK font, configurable with `--font`, and never regenerates or resamples a character.

Verification has two separate stages:

1. **Clothing only:** the new bank retains its recorded source template's atlas geometry, mask PNGs, every alpha value and permission metadata. All 88 male or 96 female source poses are rendered with the actual production compositor. Source RGBA outside the selected garments' ownership stays exact; the production runtime also rejects prohibited head and hand overlap.
2. **Complete review look:** an explicitly recorded existing hairstyle, hair color and refined expression are selected. All native poses of this actual composition are hashed, saved as an editable project, reopened and compared. The independent CharacterPack exporter is then checked by parsing and extracting every native atlas rectangle. Frame identity, source-bound gameplay profile, action cadence, one-shot jump setting and translated anchor remain exact.

Head equality in stage 1 does not claim that stage 2's deliberately selected hairstyle or expression is identical to the bald source. The library's new clothing presets do not automatically apply these presentation hairstyles.

Individual report files retain native PNGs for idle and difficult poses, source/asset/code hashes and exact download-artifact hashes. Large editable projects, independent packs and quarter-size review intermediates are written to `.review-tmp/kling-capsule-24/`, not duplicated into Git. To reproduce after cleaning that temporary directory, rerun the verifier; it will not reuse missing or altered proof files.

The [review grids](../review/) show six outfits in a fixed three-by-two layout. They use the verified production frames at constant quarter display scale and one fixed placement per outfit derived from its exported anchor. No per-pose centering, body rescaling or artwork editing occurs. Native transparent PNGs and exported packs retain full resolution. The five real action clips are shown with explicit cuts; looping actions play two complete cycles, jump once. This is a collection showcase, not a claim that those hard cuts represent newly smoothed gameplay transitions.

One shared GIF palette covers all looks and all frames, and the same indexed pixels are mirrored inside each body panel for the left view. Labels remain readable. The presentation checker decodes every GIF frame, verifies cumulative centisecond timing, one-shot container flags and exact left/right body-panel reflection.

These technical checks do not establish visual perfection or cover every possible hairstyle/clothing combination. Review actual images separately for collar, shoulder, waist and hem artifacts, especially while running and jumping.

The full export check exposed a real limit failure for charcoal tweed with the ribbon ponytail: the original PNG representation exceeded the 64 MiB CharacterPack budget. The exporter now retries lossless PNG filtering/compression only when that budget would otherwise fail. The normal encoder and portable size limits remain unchanged; no texture, frame, alpha value or timing is discarded. The exact previously failing selection now exports a 66,364,783-byte pack and all 96 native RGBA frames read back exactly. See the independent [compression regression evidence](../export-compression-regression.json). The complete collection is reverified against the final code, rather than relabeling the earlier reports as current.

[Export revalidation](export-revalidation.json) compares 15 previously accepted looks, covering 1,344 source poses, with fresh final-code results. Clothing-only RGBA, styled RGBA, motion profiles, anchors, editable project archives and ordinary independent CharacterPack archives are all unchanged; the seven male presentation PNG/GIF files are also byte-identical. Wine bow is explicitly excluded from that identity claim because a separately reviewed donor-sampling seam was repaired before release. Its revised 96-frame result receives full acceptance independently.
