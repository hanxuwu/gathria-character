# Female ivory neckline continuity

This independent candidate reduces the gray cast inside the ivory dress shoulder straps and refines a few already-owned garment edges. It keeps the existing rounded raised collar, face, head size, anatomy, silhouette, baseline alpha, poses and animation clocks. The coral dress remains on its existing raised-collar V1 bank: its only proposed change was a 54-pixel mixed-edge cleanup, which was rejected after source-color review.

## Review

Before is on the left and the candidate is on the right in actual production-compositor previews:

- [Whole native jump, right](review/wedding-raw-jump-right.gif) · [left](review/wedding-raw-jump-left.gif)
- [Native walk](review/wedding-raw-walk-right.gif) · [run](review/wedding-raw-run-right.gif) · [celebrate](review/wedding-raw-celebrate-right.gif)
- [Takeoff close-up](review/wedding-takeoff-neighbors-right.gif) · [landing close-up](review/wedding-landing-neighbors-right.gif) · [late recovery close-up](review/wedding-late-neighbors-right.gif)
- [Pose 90, actual full character at native 1×](review/wedding-90-actual-native-1x.png) · [pose 109](review/wedding-109-actual-native-1x.png)
- [All-action static comparison](review/wedding-actions-native.png) · [87–94 neighbors](review/wedding-takeoff-neighbors-native.png) · [98–105 neighbors](review/wedding-landing-neighbors-native.png) · [107–113 neighbors](review/wedding-late-neighbors-native.png)
- [Pose 109 source / baseline / candidate / changed-pixel mask](review/wedding-109-ownership-proof-native.png) · [110](review/wedding-110-ownership-proof-native.png) · [111](review/wedding-111-ownership-proof-native.png)

Whole-character GIFs use fixed 0.5 display scale; close-ups use native 1× pixels and follow the unchanged neck guide. They use source frame order, native 24 FPS with cumulative centisecond rounding, and one palette per clip. All review GIFs play once. The underlying CharacterPack retains each source action's original loop setting. Native-strip diagnostic previews do not replace the separate gameplay run/jump/landing-route checks.

## What changed

The broad gray areas were mostly already-owned garment pixels, not original clothing being restored by an erroneous head mask. Source/current/ownership diagnosis is recorded in [diagnosis.json](../../../artwork/core-look-continuity/neckline/diagnosis.json). The existing rounded collar design is preserved.

The same pose-registered shoulder-only treatment is applied across all 96 native poses. It lifts source-neutral cloth shading toward the current ivory material, retains dark ink, warm skin shadows and source texture, and feathers into unchanged garment shading. It changes 207,917 pixels in total across the bank; it does not brighten the whole torso or skirt. No new artwork, face, skin or anatomy was generated for this finish.

Native 109/110/111 also retain a small existing-owned edge refinement (93/124/112 inspected pixels), covering parts of the collar, straps and a little chest edge; this is not exclusively the lower U-shaped neckline. Every ownership mask is exactly unchanged. A first study proposed 54 additional edge pixels in native poses 109, 110 and 111, but native source inspection showed warm antialiased outline mixed with adjacent colors. Those additions were rejected rather than mislabeled as neutral source cloth. The final bank preserves this edge and changes only existing owned garment pixels within existing permissions.

The reusable bank is [core-ivory-finished-collar-v2.zip](assets/core-ivory-finished-collar-v2.zip), independently named `Ivory finished neckline`. Its baseline [core-ivory-raised-collar-v1.zip](../../core-look-followup/neckline/assets/core-ivory-raised-collar-v1.zip) is retained. Full artifact digest, per-frame source/composed hashes, exact changed runs, and unchanged ownership hashes are recorded in [finish.json](../../../artwork/core-look-continuity/neckline/finish.json).

## Protection and compatibility

The existing `female-core-collar-occlusion-v1` profile is unchanged, including its inherited original-cloth and explicit authored-collar semantics. Its SHA-256 remains `7184dd0d808a7af45c6d1c28f610d316dff729a8549b1c6dd160f2fa1fb59f50`. This candidate requires no new permission profile or compositor behavior. The original female source pack and registration are unchanged.

[Runtime report](runtime-report.json) checks the actual importer/compositor, all 96 source-bound frames, exact agreement with authored RGBA, changed-pixel scope, alpha preservation, all-frame save/reopen equality, and every pixel of an independently exported CharacterPack. Native animation frame lists, FPS and loop metadata remain exact. [Source integrity](source-integrity.json) separately compares retained head pixels directly with source RGBA, verifies every original hand region against the baseline, and verifies zero added ownership. Packaging checks decoded ownership masks against the unchanged baseline masks. [Presentation report](presentation.json) records actual-compositor provenance, GIF frame lists, timing and digests.

The temporary `.wardrobe.zip` and `.character.zip` proof artifacts are generated under `/tmp/core-continuity-neckline/runtime/`; the small garment bank is the reusable committed asset. Existing saved projects and old garment IDs continue to load unchanged.

## Visual limits

This is a modest cloth-shading and edge finish. It does not claim that every neckline is flawless. Dark upper strap shadows under the jaw, especially native 90/100/102, remain; source blur and pose-dependent lighting also remain. Removing those wholesale would erase intentional ink/shadows or require a different authored clothing boundary. The warm mixed outer neckline edge is preserved, including native 109–111; its ownership was not expanded to chase a whiter result. Small refinements remain confined to the already-owned cloth side.

The coral and early `*-study-*` boards are diagnostic studies, not selectable new banks. The first study’s 54-pixel extra coverage is explicitly rejected and is absent from the final bank. The final `finish.json`, actual runtime reports and actual-compositor GIFs define the accepted candidate. Static all-action review and an independent review of the actual GIF frame sequences across all five actions, including native 87–94, 98–105 and 107–113 neighbors, found no new isolated brightness step. Warm shadows and dark outlines remain. Left-facing frames are mirrored before GIF quantization; each clip has its own palette, so the resulting GIF RGB pixels are not claimed to be exact mirrored duplicates. Final visual judgment should use the GIFs at normal display size as well as native crops.

## Reproduce

```sh
python scripts/core-continuity-neckline-diagnose.py
python scripts/core-continuity-neckline-finish.py --package --looks wedding
node scripts/core-continuity-neckline-runtime.mjs
python scripts/core-continuity-neckline-integrity.py
python scripts/core-continuity-neckline-present.py
```

These scripts write only the new continuity study, new independent bank and review outputs. No old garment, source pack, registration or permission profile is rewritten.
