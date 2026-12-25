# Female side sleeve follow-up

This isolated top repairs the cream blouse's near sleeve across the 50 native jump frames (52–101). It replaces the hanging cape shape with a short round puff sleeve and a cuff aligned with the original arm. The other 52 native frames are byte-for-byte identical in the actual compositor. Source footage, shared registration, frame order and animation timing are unchanged.

The garment remains `core-side-female-sleeve-root-v2` at [assets/female-sleeve-root.garment.zip](assets/female-sleeve-root.garment.zip). Its immutable digest, baseline digest and exact changed-frame bounds are recorded in [the fit recipe](../../../artwork/core-look-followup/side/fit-controls.json). This is a source-specific improvement, not a claim that every blouse pose or other garment has been repaired.

## Visual evidence

- [Actual run → single jump → run, before/after, right](review/gameplay-run-jump-run-comparison-right.gif) · [left](review/gameplay-run-jump-run-comparison-left.gif).
- [All 50 raw jump source frames, before/after, right](review/raw-jump-before-after-right.gif) · [left](review/raw-jump-before-after-left.gif). These loop only as diagnostic source strips; the source contains more motion than the gameplay single jump.
- [Actual gameplay entry](review/boundary-gameplay-entry-native.png), [gameplay landing](review/boundary-gameplay-landing-native.png), [final 97–101 poses](review/boundary-tail-native.png), [native entry poses](review/boundary-entry-native.png), [raised/lowered sleeve transition](review/boundary-raised-lowered-native.png), [flight](review/boundary-flight-native.png), [recovery](review/boundary-recovery-native.png).
- Difficult same-frame details: [52](review/native-52.png), [60](review/native-60.png), [67](review/native-67.png), [81](review/native-81.png), [98](review/native-98.png), [101](review/native-101.png).

The actual production exporters also write the individual `gameplay-run-jump-run-{before,after}-{right,left}.gif` files. The comparison GIF uses the same compositor frames and unchanged production sequence. It is an artifact comparison, not a browser capture. [Native/runtime pixel proof](native-runtime-match.json) confirms all 50 before/after fitting previews exactly match the production compositor. Every final runtime report and GIF presentation record carries the garment SHA so a stale preview cannot silently stand in for the delivered bank.

## Artwork and provenance

Three independently generated reference paintings provide **cloth only**: a forward-arm sleeve (native 52), a raised-arm sleeve (60), and a lowered-arm sleeve (67). Their painted faces, bodies, arms and hands are discarded. These are new painted clothing donors, not accurately extracted video layers. The original source character supplies all anatomy.

The source PNGs, traced cloth contours and pose controls are retained under [artwork/core-look-followup/side](../../../artwork/core-look-followup/side/). Each trace intersects the donor's original alpha. Earlier prototypes incorrectly promoted transparent black pixels to opaque cloth; preserving that alpha removes the black dotted sleeve-root edges. No frame-opacity fade, source-pose morph or timing change hides a donor switch.

The lowered sleeve and armpit fabric have independent maps. The root stays local to the near sleeve instead of following a potentially occluded waist landmark across the chest. Original foreground arm pixels are restored where older cloth obscured them; poses 98–101 have explicit reviewed source-forearm contours. Head and hand protection remains unchanged. Bottom/skirt and shoes use their existing banks; no new anatomy or skirt artwork is generated.

## Technical verification and limits

[Runtime report](runtime-report.json) verifies actual import/composition, all 102 source frames, exact preservation of the other 52 frames, save/reopen, independent exported atlas pixels, and the existing `kling-female-side-single-jump-v6` gameplay metadata. [Presentation metadata](presentation.json) records the source frame sequence, timing and GIF digests. The raw source strip and gameplay single jump are kept distinct.

Visual review finds the raised sleeve no longer hangs below the arm, the lowered cuff follows the bicep, and the conspicuous native 67 pink wedge and recovery sleeve-root fragments are removed. Existing source pose changes and other blouse defects remain: native 53 still has an old arm/waist patch; collar and hem defects outside this near-sleeve scope are retained. In the actual landing route, native 84 returns to the unchanged native 41 run sleeve, whose horizontal puff is wider; this existing run artwork was deliberately kept and the transition should not be described as visually seamless. Technical checks do not establish that the entire outfit is visually flawless.

Reproduce from the repository root:

```sh
python scripts/core-followup-side-fit.py
node --expose-gc scripts/core-followup-side-runtime.mjs
python scripts/core-followup-side-present.py
```

[Lowered-arm protection proof](lowered-guard-report.json) separately covers 29 lowered-arm frames: protected head/hands, bottom/shoes and registered visible far-arm skin all remain exact against the baseline. The root repair has no protection exceptions.

The fit uses `core-followup-side-forward.py` and `core-followup-side-lowered.py`; the runtime proof uses the production importer, compositor, gameplay controller and GIF/CharacterPack exporters.
