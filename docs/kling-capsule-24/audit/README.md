# Independent capsule cloth review

This file separates draft diagnostics from accepted final artwork. An unchanged
ownership mask or alpha channel does **not** prove that sampled donor RGB is safe:
generated skin or background can still be painted inside an otherwise valid
clothing mask. Review uses the actual fitted clothing images as well as the
donor traces, and checks scope against source-bound pose guides.

The important comparison boards below are self-contained. Historical input
JSON records retain the exact original paths and hashes; redundant author
prototype files may subsequently be archived outside the checkout. Those paths
are provenance records, not promises of live download links.

## Draft female fitting review

The first independent review inspected female-day `prototype-v3` and
female-evening `prototype-v2`. These are draft inputs, not approved final banks.
[Exact input files and SHA-256](initial-inputs.json) identify the images used.

- [Female day: native 0 / 55 / 90 / 109 regions](female-day-initial-native-regions.png)
- [Female evening: native 0 / 55 / 90 / 109 regions](female-evening-initial-native-regions.png)

The boards crop at native 1× around the unchanged shoulder/waist registration;
they add a neutral background and labels without resampling or editing artwork.
The complete tweed and celestial difficult-pose contact sheets were also viewed.

The day draft's porcelain and lavender designs show orange strips along the far
bodice/skirt edge. Their author identified donor-arm trace boundaries needing
correction and is revising them. Navy, coral and jade did not show the same
obvious contamination in these inspected regions. This is a limited visual
finding, not a color-classifier proof of every texel.

The evening draft's six inspected neckline/bodice regions did not show obvious
new donor skin/background contamination, but all designs still expose the common
waist sampling problem. The celestial and ice dresses have abrupt side blocks
at the bodice/skirt join, most apparent at native0 and native90. The lemon dress
also stretches its leaf pattern into long vertical green strips around the waist
at native109; the day tweed draft shows related gray vertical streaks. These
issues remain visible despite exact original masks and source-frame bindings.

These draft versions are **not accepted for publication**. The shared waist UV
mapping and the affected day donor traces need another render, followed by a
review of the exact final images and actual exported playback. Original source
blur/head-pose changes are separate from new cloth errors.

## Later draft checks: waist and donor-boundary sampling

Female-day `prototype-v4` removed the large donor-arm strips and the old fixed
vertical sampling streaks, but the new overlap mapping repeated waistband/bow
details. The clearest symptom was a second cream triangular band on coral
native109. The [v4 region board](female-day-v4-native-regions.png) and
[its exact inputs](day-v4-inputs.json) retain that diagnostic.

The next fitted versions improve those specific waist problems:

- [Day v5 native regions](female-day-prototype-v5.png),
  [input hashes and crop coordinates](female-day-prototype-v5.json).
- [Evening v5 native regions](female-evening-prototype-v5.png),
  [input hashes and crop coordinates](female-evening-prototype-v5.json).

The day coral/porcelain duplicate bands are gone. Evening celestial keeps its
complete gold waistband without the former flat side-padding block. These are
local improvements, not final publication approval.

Reviewing all 16 complete day poses exposed a separate far-skirt problem that
the waist-only crop did not fully show. Lavender has brown/cream horizontal bars
at the far skirt side in native58, 86, 89, 90, 104 and 109; porcelain has related
blue/cream bars, and tweed stretches its weave horizontally there. The evening
v5 native90 armpit regions also stretch into horizontal stripes, especially the
gold celestial and green lemon cloth. The common mapping clamps UV coordinates
outside the donor's row width to one boundary column, which repeats that column
across a wider target region. Matching ownership/alpha does not catch this RGB
artifact. The authors are revising the shared sampling without moving the
source body or changing the reviewed clothing masks.

[Exact v5 full-pose contact inputs](v5-contact-inputs.json) record the available
contact sheets; the day six were inspected in full. The evening v5 native
regions were inspected; listing an available contact does not claim that every
evening contact has been reviewed. Final static and actual-player/GIF acceptance
must refer to the later frozen releases, not these rejected draft versions.

## Reviewed v6 candidates

The independent review inspected all twelve v6 designs in all sixteen complete
contact poses and the native-size 0 / 55 / 90 / 109 regions. The exact inputs are
recorded in [v6 contact inputs](v6-contact-inputs.json),
[day region inputs](female-day-prototype-v6.json) and
[evening region inputs](female-evening-prototype-v6.json).

- [Day v6 native regions](female-day-prototype-v6.png).
- [Evening v6 native regions](female-evening-prototype-v6.png).

The former lavender brown/cream bars, porcelain blue/cream bars, tweed streaks
and evening armpit stripes are absent in these inspected v6 poses. Waistband
duplication did not return. No obvious new generated skin or donor-background
contamination was visible in the reviewed fitted images. These candidates are
suitable for production of the complete native banks, followed by exported
runtime playback review.

The boundary completion reflects adjacent painted cloth into occluded fit
regions; it is a 2D clothing completion, not an extracted original back layer.
The fixed approved skirt cut and its original alpha/ownership edges, some
compressed/folded motifs in deep crouches, and source-video blur remain. Static
review does not certify every arbitrary
hair/face/outfit combination or every animation transition. Final production
hashes and playback evidence belong to the four release files and runtime
verification reports.

One later full-playback review identified a thin bright red sampling line in
the wine-bow skirt below the waistband. Its independent wine-only refinement
moves sampling past the donor's first invalid cloth row, without changing the
shared mapping or the other 23 designs. The [native 58 / 102 / 109 comparison](wine-final-refinement.png)
and [input hash](wine-final-refinement.json) show that line removed. The final
wine production comparison uses this refined approved candidate; the other
five evening candidates remain at their approved v6 bytes.

## Approved candidates versus production

Independent byte comparisons bound the approved prototype images to the final
production outputs before catalog publication:

| Group | Exact comparisons | Evidence |
| --- | --- | --- |
| Male day | 72 native PNGs | [Match report](male-day-approved-production-match.json) |
| Male evening | 36 native PNGs | [Match report](male-evening-approved-production-match.json) |
| Female day | 96 approved native-pose records and 42 PNG/contact files | [Match report](female-day-approved-production-match.json) |
| Female evening | 96 approved native-pose records and 43 PNG/contact files, including the wine-only refinement | [Match report](female-evening-approved-production-match.json) |

Each report pins its release SHA-256. Female pose-record comparisons include
RGBA, composed-image and ownership hashes, plus the author sampling controls.
The male reviews were approved by the primary reviewer; this section independently
checks that the corresponding production images retain those approved bytes.
Redundant prototype images may be archived after these comparisons; the records
retain their exact hashes and original locations.

The [publication report](../publication.json) validates all 24 archives, all
2,208 native garment frames, source/registration bindings, identical ownership
PNG bytes and decoded atlas alpha against the actual fitting template. The
separate frozen preservation baseline remains the original 113-row registry.
These checks support preservation and coverage; actual styled playback review
remains a separate acceptance step.

## Lossless export-budget regression

The actual charcoal-tweed + ribbon-pony / copper / joyful-v2 saved project
exceeded the existing CharacterPack PNG budget with the ordinary encoder.
Ordinary exports retain that encoder and its bytes. Only an oversized PNG total
or final ZIP triggers a lossless compression retry; it retains the smaller
encoding of each sheet and still rejects any result above 64 MiB. A failed
retry does not return a partial pack. Retry progress is reported separately.

The [actual saved-project regression](../export-compression-regression.json)
produced a 66,364,783-byte ZIP, including 18,685 bytes of metadata and ZIP overhead,
within the unchanged 67,108,864-byte limit. All three atlas pages, covering all
96 frames, preserve RGBA, transparent RGB, alpha, color chunks, frame rectangles,
anchor and gameplay timing. Portable-pack readback also passed. Six additional
compositor tests cover the ordinary byte-preserving path, both budget triggers,
keeping the smaller page, and explicit failures after the retry; all 26
compositor tests passed.
