# Independent visual audit notes

This audit includes **initial draft diagnostics and final reviews**. The final asset SHA sections below determine acceptance; earlier study snapshots are not final asset evidence. The baseline is commit `d39abe307ab05cf5d84bc9ae26a4ecad2f029cce`.

Accepted: the final side garment `b9ea8b9729a6e9266558ef516b068566b69b8bc836cc646dfba1abdbe20ea0d4` is visually acceptable for the scoped run/jump sleeve-continuity improvement, and final ivory `8ee989dc3289733593756e141f080d50a608936873962ac6cdba29d95c7dc3b0` is acceptable for the existing-clothing shoulder-strap tone correction. Their actual exported GIFs were decoded and reviewed. Remaining source-pose, unchanged-walk and protected neckline-edge limitations are documented below.

## Findings before this iteration

The native side landing84 sleeve is compact and round, while unchanged run41–47 uses a much wider horizontal puff with a loose underside. The full run34–51 loop, its51→34 wrap and run34→jump55 entrance need one coherent sleeve design. The source itself also changes head orientation and arm posture at84→41; clothing repair cannot make that original pose transition seamless.

Original-view day/ivory native109–111 show a gray halo wider than the intentional dark neckline outline. Gray strap wedges are more conspicuous in ivory. Thin lineart and natural neck shadow should not be erased just to make the region uniformly bright.

## First side draft: actual anatomical diagnosis

The `far-review-{34,38,51}.png` boards show source, previous garment and first candidate at4× nearest-neighbor magnification with native-coordinate grids. They are inspection crops, not replacement artwork.

- Native34 `(219,430)` is orange far-shoulder skin beside the near-arm outline. The candidate exactly restores the source there; a before/after delta is not automatically anatomical damage.
- Native38 `(275,458)` is chest/neck skin inside the source neckline, not a visible far arm. That candidate pixel also exactly restores the source.
- Native51 `(212,439)` has source alpha17 at an antialiased near-shoulder boundary. It is not opaque visible far-arm skin.
- Native34/51 retain a pale crescent of the previous wider sleeve behind the narrower near sleeve. In native34 it is visible aroundx197–216/y450–480. It must be removed or given a coherent clothing interpretation; a coarse far-arm segment misses part of this old remnant.

The `far-delta-*.png` overlays separate changed coarse-far pixels that became **exact source** (blue) from those still different from source (pink). The corresponding JSON is a draft diagnostic only. For example, native34 has362 changed coarse-far labels:118 exact-source restorations and244 still different. The latter straddle the near/far boundary, so declaring every label a false positive would be incorrect.

This audit does not edit shared source registration, garment ownership, runtime protection or clothing assets.

## Adoption requirements found in the current implementation

`sideProjectCollection` recognizes the current core top ID. Merely substituting V3 for V2 would misclassify old V2 projects, and removing active V2 would fail the preserved-assets registry. Historical V2 must remain recognizable and selectable without silently replacing saved artwork.

The old clothV2 review covers only89/90/93/101/102/103; the current authored collarV1 adds89–92/99–103. There is no current head-region permission for109–111. Any necessary new reviewed coverage must get independent identity and provenance; existing profile/registry bytes must remain pinned.

## Revised candidate static review

The `revised-forward-{34,38,49,51}.png` boards show a later draft at3× nearest-neighbor magnification. They supersede the first-draft anatomy concern for these four inspected poses only. Native34's pale crescent has been removed and the far arm again follows the source's orange silhouette. Native51 also preserves the visible source far arm; native38 no longer has the floating old sleeve wing. Native49's forward donor avoids the earlier pointed lower sleeve. The small cream area between the arms below the native34 cuff corresponds to the source tank-top torso, not exposed far-arm skin.

The compact puff design is closer to the accepted jump sleeve. Complete running-cycle playback,48→49 donor continuity,51→34 wrap,84→41 landing and34→55 entry still require a final export review; these static crops do not prove motion is seamless.

The original-view collar study was inspected for wedding88/89/90/91/99/102 and both outfits109–111. Wedding88's broad gray strap interior is visibly lighter while the black neckline and outer contours remain. The109–111 cleanup is smaller: it reduces thin gray fringe without changing the face, hands or shoulder shape. Natural gray strap-top shadows in99/102 remain reasonable. The author's additional109–111 points are reported outside the head mask; if confirmed by the final delta audit, those edits do not require broader head-region permissions. Temporal brightness consistency still requires adjacent-frame/export review.

That collar paragraph describes a preliminary study, not the final asset contract. The proposed54 extra ownership pixels at109–111 were subsequently rejected as ambiguous warm edge pixels and removed from the final candidate scope. Their early static appearance is not evidence of accepted source-cloth ownership. Final ivory review must use the subsequently frozen asset and actual exports, with color changes confined to previously owned clothing pixels.

## Unchanged idle/walk scope check

`action-boundary-scope-native.png` compares source and clothing at idle0, walk16/27, run34/41 and jump84. The idle0/walk16 sleeve hangs lower with a straight arm, which largely explains its difference from the new compact bent-arm run sleeve. Walk27 still has an older wide, outward-flaring sleeve; that difference is visible and should not be described as entirely pose dependent.

`walk-run-boundary-native.png` checks actual walk-tail31–33 followed by run34, including the old run34 for comparison. The source itself changes from a more frontal straight-arm pose to a more side-facing bent-arm pose at33→34. The compact sleeve slightly emphasizes the cuff-height change, but the main transition already existed in the source and old garment. This is not a blocker for the scoped run/jump consistency update. The unchanged walk flare is a remaining cross-action limitation, suitable for targeted later correction rather than a rewrite of all102 frames.

## Final side GIF frame review

The reviewed final garment SHA256 is `b9ea8b9729a6e9266558ef516b068566b69b8bc836cc646dfba1abdbe20ea0d4`. `export-gif-review-inputs.json` records the exact production GIF bytes inspected. The `export-*.png` boards decode those GIFs; they do not recompose native artwork or simulate a new sequence.

All18 running frames were inspected in order, including48→49 and51→34. The revised cuff follows a more consistent compact sleeve silhouette without the earlier wing or pointed underside. The diagonal-to-upright donor fold change remains perceptible at48→49; it does not introduce a detached cuff or silhouette spike. The51→34 wrap has no additional sleeve-design pop.

The three exported takeoff boundaries34→55,40→54 and46→57, plus landing84→41, were compared against their before-GIF frames. The run sleeves now agree better with the already compact jump sleeves;84→41 is the clearest improvement. The underlying source changes in head angle, torso lean and arm pose remain, especially at action boundaries. This is a scoped clothing continuity improvement, not evidence of perfectly seamless source motion.

The final side candidate is visually acceptable for this scope. `export-gif-mirror-check.json` confirms the entire18-frame run and76-frame gameplay export on the left match the inspected right GIFs exactly when mirrored, with identical frame durations. This pixel equality extends the visual result to both directions; it does not replace the visual review itself.

## Final ivory GIF frame review

The reviewed final ivory SHA256 is `8ee989dc3289733593756e141f080d50a608936873962ac6cdba29d95c7dc3b0`. `export-ivory-review-inputs.json` records all16 actual GIF files. The final asset's technical report limits207,917 changed pixels across96 source poses to existing clothing ownership; no new ownership is accepted. The rejected54 warm mixed-edge pixels from the preliminary study are not part of this visual acceptance or any claim of new source-cloth ownership.

The `export-wedding-raw-*-right.png` boards decode all96 distinct source poses across idle, walk, run, jump and celebrate. GIF encoding combines repeated identical holds, so the distinct decoded counts are4/25/16/39/12 respectively; the cumulative hold timing remains in the GIFs. All of these neck/shoulder regions were inspected in sequence. The native GIF neighbor boards inspect87–94,98–105 and107–113 more closely, including a left-facing98–105 check.

The strap interior is more consistently ivory across poses, especially where broad gray strips previously stood out. No newly isolated bright/dark frame was observed in these sequences. Dark lineart and warm neck shadows remain. Deep strap-top shading below the jaw at90/100/102 and the existing mixed neckline rim at109–111 remain visible; this correction does not claim to remove every gray edge.

The final ivory candidate is visually acceptable for this bounded tone correction. `export-ivory-mirror-check.json` confirms matching left/right frame durations. Unlike the side export, the separately palette-quantized ivory GIFs have small color differences between directions, so they are not claimed to be pixel-identical mirrors. The inspected left landing sequence retains the same silhouettes and treatment. This review is based on decoded final GIF imagery, separately from the project's technical integrity checks.
