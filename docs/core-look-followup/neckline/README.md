# Female original-view collar follow-up

This candidate gives the coral day dress and ivory wedding dress a slightly higher, rounded neckline in nine difficult native jump poses. The old broad gray lower-neck rim is covered by **new clothing**, not repainted skin and not an alleged extraction of original cloth. The face, chin, head size, body geometry, source frames and motion clocks are unchanged.

## Review

Actual production compositor output, before on the left and new collar on the right:

- [Coral complete native jump, right](review/day-raw-jump-right.gif) · [left](review/day-raw-jump-left.gif)
- [Ivory complete native jump, right](review/wedding-raw-jump-right.gif) · [left](review/wedding-raw-jump-left.gif)
- [Coral takeoff neighbors at native 1×](review/day-takeoff-neighbors-right.gif) · [landing neighbors](review/day-landing-neighbors-right.gif)
- [Ivory takeoff neighbors at native 1×](review/wedding-takeoff-neighbors-right.gif) · [landing neighbors](review/wedding-landing-neighbors-right.gif)
- [Coral pose 90, whole character at native 1×](review/day-90-native-1x.png) · [Ivory pose 102](review/wedding-102-native-1x.png)
- [Coral native takeoff contact sheet](raised-collar/day-takeoff-native-neighbors.png) · [Ivory native landing contact sheet](raised-collar/wedding-landing-native-neighbors.png)
- [Source / old clothing / new collar / exact ownership extension](raised-collar/day-90-source-current-collar-mask.png)

The full jump GIFs use the original 39-frame jump strip, fixed 0.5 display scale, native 24 FPS and one palette per clip. They play once. The close-ups follow the unchanged neck guide for inspection at native 1×; they are not different animation drawings. Left-facing previews mirror the complete source frame. The short neighbor GIFs are diagnostic excerpts, not complete actions or claims of newly validated gameplay transitions.

## Independent assets

| New garment                   | Baseline retained unchanged | Artifact                                              |
| ----------------------------- | --------------------------- | ----------------------------------------------------- |
| `core-coral-raised-collar-v1` | `coral-daydress-v9`         | [Garment ZIP](assets/core-coral-raised-collar-v1.zip) |
| `core-ivory-raised-collar-v1` | `ivory-wedding-dress-v10`   | [Garment ZIP](assets/core-ivory-raised-collar-v1.zip) |

Each bank has 96 source-bound poses. Only native frames **89–92 and 99–103** change; the other 87 frame patches and ownership masks are byte-equivalent after decoding. Existing torso, waist, skirt and item-scoped hand reviews are inherited. These new IDs do not overwrite the old garments or old saved projects.

The new assets use the original female source pack (`90a7d2a2…`) and registration (`c2b19a7a…`), at 704×1056. Full SHA-256 values, per-frame source/composed RGBA hashes, changed-pixel runs, collar curves and exact new ownership are recorded in [the art report](../../../artwork/core-look-followup/neckline/raised-collar-study.json). The file is at `artwork/core-look-followup/neckline/raised-collar-study.json` in the repository.

## How the artwork was made

The generated donor [raw artwork](../../../artwork/core-look-followup/neckline/raised-collar-imagegen-raw.png) provides actual collar binding relief. Only the cloth-side color ratios and double binding relief are sampled; no generated face, neck, body shape or alpha is pasted into a frame. The donor's relief is fitted to a seven-anchor smooth native collar curve in each reviewed pose, matched to the unchanged garment body and blended into its cloth region. Its binding contrast is strengthened to match the existing dress illustration. Ivory uses the same cloth relief with neutral shading; it visibly has a brighter narrow rolled edge.

The curve and coverage are authored clothing design choices. The newly covered lower-neck area is intentionally not source-visible skin any more. Original source archives, registration and old permission files are untouched.

The earlier inside-existing-ownership shade-only study was rejected because it did not sufficiently improve the native 1× result. Files named `*-study-*` directly in this directory and `artwork/core-look-followup/neckline/study.json` document that rejected attempt. They are not the released garment assets. Files under `raised-collar/` are authoring studies; files under `review/` come from the real runtime compositor.

## Protection and compatibility

The independently named `female-core-collar-occlusion-v1` profile has kind `gathria-neckline-collar-occlusion` and purpose `authored-collar-coverage`. It inherits `female-neckline-cloth-v2` without changing its old permission rows, then adds only the recorded new clothing coverage. Its SHA-256 is `7184dd0d808a7af45c6d1c28f610d316dff729a8549b1c6dd160f2fa1fb59f50`.

New owned coverage must retain the native source alpha and must remain nontransparent. Hands retain priority. Unselected/default clothing and older permission profiles do not acquire the new coverage. The new V3 garment explicitly opts in; standalone CharacterPack metadata records its profile kind, purpose, ID and digest so it cannot be confused with original-cloth extraction. These are baked source-frame garments, not a new skeletal animation or a replacement source video.

## Technical acceptance

[Runtime report](runtime-report.json) verifies the actual wardrobe importer and compositor, all 96 frames of each garment, unchanged pixels outside the authored collar edits, exact alpha, all-frame save/reopen equality, and every pixel of the independent exported CharacterPack. It also checks that native action frame lists, FPS and loops are retained and the export metadata names the new clothing coverage. [Presentation report](presentation.json) proves that all 18 changed runtime frames match the authored RGBA output and records each GIF's frame IDs, timing and hash.

[Source integrity report](source-integrity.json) separately compares actual runtime PNGs with source RGBA. Every retained head pixel outside inherited cloth and new explicit collar coverage equals the source exactly; all original hand-region pixels equal the baseline garment rendering. Whole-frame alpha is unchanged, and new covered pixels retain exact nonzero source alpha.

The generated `.wardrobe.zip` and `.character.zip` proof artifacts remain in `/tmp/core-followup-neckline/runtime/` to avoid checking in a second full source archive; the small independent garment ZIPs above are the reusable shipped assets. Reproduce them with the commands below.

## Visual acceptance and remaining work

Static native-size review and adjacent-pose review show a clear reduction of the broad gray lower-neck rim, with a rounder pose 91 curve and a coherent binding through takeoff and landing. The 92→93 and 103→104 boundaries align relative to the torso; extra skin coverage on 93 or 104 was deliberately unnecessary. The ivory bright binding is a visible new design feature, not an assertion that the old neckline was recovered exactly.

This does **not** complete all neckline and shoulder work. Existing gray vertical strap remnants and thin gray edging around native 109/111 remain. Source blur and source-frame style variation are also retained. Technical checks do not establish that every transition is visually perfect; review the actual GIFs at normal scale before broadening adoption.

## Reproduce

```sh
python scripts/core-followup-neckline-raised.py --package
node scripts/core-followup-neckline-runtime.mjs
python scripts/core-followup-neckline-integrity.py
python scripts/core-followup-neckline-present.py
```

The first command writes two independent banks and their explicit source-bound coverage profile; it never modifies runtime implementation files or old permissions. Runtime support for this separately named profile is required. The second command exercises production import/composition/save/export, and the third makes review media only from those actual composed PNGs.
