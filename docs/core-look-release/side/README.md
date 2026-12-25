# Side daily clothing review

Only the male shirt's source pose **72** is adopted for the independent `core-daily` entry. Its diagonal cuff and underarm texture improve the former rectangular sleeve cut. The old tailored banks, shared registrations, original Kling sources and motion clocks are unchanged. The male trousers remain the existing tailored asset.

**The female revisions are not adopted.** Both the packed five-pose experiment and the smaller rounded-sleeve draft remain review material. The female core look continues to use the existing tailored blouse and skirt. In the first experiment, the sleeve cap is visibly flat and the neighboring poses change volume abruptly. The last draft improves the rounded cap but exposes too much of the raised armpit in pose59 and still changes at the range boundaries. These require a separately painted sleeve-root/underarm donor before release. Technical import success does not make either female revision visually acceptable.

## Accepted male local repair

- [Native source / old / new comparison](review/male-072-native-1x.png) · [2× nearest-neighbor detail](review/male-072-native-2x.png) · [unchanged neighboring poses](review/male-neighbors.png)
- [Actual compositor GIF, right](review/runtime/male-jump-right.gif) · [left](review/runtime/male-jump-left.gif)
- [Candidate garment ZIP](assets/male-shirt.garment.zip), ID `core-side-male-shirt-v1`.
- SHA-256: `ee3c790d03f11635b951766f72a0d11303c55e3c6efab75b3de6846b2d99b0e2`.

Source72's old registered `nearHand` covered the upper arm and axilla from a horizontal line at y323. A short sleeve reaching that line was cut into a rectangle. The new item-local review starts from the already reviewed hand contour, preserving its existing cloth exclusions, and clips only the proximal upper-arm region. Actual fist and distal forearm pixels remain source pixels; no shared protection or head boundary is edited. [The source overlay](review/male-072-hand-review.png), original/previous-item/new binary masks and exact changed RGBA/ownership crops are recorded under `proof/male/072/` and `repair-report.json`. The current review releases 1,089 source-visible pixels from the previous item's hand region; only a subset becomes sleeve material.

The donor is the existing painted terracotta shirt. This is local clothing fitting, not a newly extracted video layer, a pose warp or regenerated character. Only frame72 changes; all other106 male frame patches and ownership masks remain identical. Male97/100 still have visibly imperfect sleeve fits and are explicitly outside this accepted repair.

## Female studies — not adopted

- [Five-pose experiment detail](review/female-062-native-2x.png) · [neighbor comparison](review/female-neighbors.png).
- [Final rounded-sleeve draft, native poses58–66](draft-review/female-58-66-native.png). This draft is not the candidate ZIP and has never been connected to a built-in entry.
- [Actual compositor GIF of the rejected packed experiment, right](review/runtime/female-jump-right.gif) · [left](review/runtime/female-jump-left.gif).
- `assets/female-blouse.garment.zip` is the rejected, technically valid five-pose study, ID `core-side-female-blouse-v1`, SHA-256 `f2171be241e57b95194f7a07af0ff513711feee50eeed8f7be6386b6addc79ef`.

The trial preserves the source body/head/hands and existing torso art, replacing the old hanging sleeve from existing isolated painted puff artwork. Its visual problems are recorded rather than hidden by changing the source pose or expanding head protection. Female23 waist and40 run sleeve are unchanged; no new skirt asset is claimed.

## Technical checks and reproduction

`runtime-report.json` records the real project importer, production compositor, save/reopen and independent CharacterPack export. Every209 frame is checked, including106 unchanged male frames and97 unchanged female frames. All exported native RGBA frames match the compositor, and reopened projects preserve pixels and selections. The imported candidate protection is evaluated by production code, not just authoring masks. Independent source/registration hashes, native reversible before/after patch+ownership PNGs and unchanged-frame lists are in `repair-report.json`.

```sh
python scripts/core-look-side-fit.py
node scripts/core-look-side-runtime.mjs
python scripts/core-look-side-review.py
```

Actual exported `.wardrobe.zip` and `.character.zip` verification artifacts are placed in `/tmp/core-side-runtime/`; they are reproducible, not checked in as duplicate large archives. Runtime GIFs above are generated from the actual compositor PNGs. They loop the full raw source jump strip for diagnosis; they do not change or certify production one-shot run→jump→run transition behavior. The workbench integration has separate UI validation.

Reusable clothing controls, donor hashes and frame-specific reasons are in `artwork/core-look-release/side/fit-controls.json`. The rejected final female draft controls are in `female-draft-controls.json`. Neither file changes skeleton anchors or shared registrations.
