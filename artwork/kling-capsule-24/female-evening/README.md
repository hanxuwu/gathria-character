# Female evening and holiday cloth donors

These six designs were generated on 2026-12-02 using the approved female Kling reference. The retained prompts and original generated PNG copies are recorded in `provenance.json`.

| Design | Distinct painted details |
| --- | --- |
| Celestial midnight | Large gold moons/stars, dark satin folds, double gold hem border |
| Wine bow | Princess seams, wine satin, flat contrasting waist bow |
| Lemon Riviera | Large lemon/leaf clusters, inset pockets, gold waistband |
| Rose gingham | Broad gingham, rounded collar applique, buttons and curved pockets |
| Monochrome mod | Curved contrast bodice, large buttons, bold skirt panels |
| Ice pearl | Large opaque floral embroidery, pearl-like sewn ornaments, silver sash |

`donors.json` contains hand-reviewed clothing polygons and pose-sampling controls. The polygons describe donor cloth, not a replacement character silhouette. `*-cloth-trace.png` and `cloth-trace-overview.png` show the selected cloth surfaces for inspection. Armhole and neck boundaries were explicitly tightened after inspecting the first cutouts; generated skin and antialias fringe are not intentionally sampled. Warm ivory cloth is not identified using a skin-color classifier.

The design sheets are **concept donors**, not runtime screenshots. Their heads, anatomy, limbs, shoes, transparent-edge artifacts and background are discarded. Only cloth RGB is fitted to the existing `core-ivory-finished-collar-v2` garment bank with the shared `scripts/capsule24-female-common.py` workflow. The approved source frames, mask ownership, alpha, registration, frame order and collar permission profile stay fixed. This is a new fabric/detail collection on the established sleeveless A-line cut, not new sleeve lengths or cloth physics.

The skirt hem follows the reviewed runtime silhouette. Its exact curve can differ from the donor drawing. Plain adjacent painted cloth completes hidden donor areas; those areas are authored completion, not layers extracted from a video.

The bodice trace includes each complete waistband, with the skirt sample starting below it. Occluded widths outside a donor row use reflected adjacent painted cloth rather than stretching one edge pixel across the surface; this is explicit texture completion, not additional source-video detail.

Before publication, Wine bow received a narrowly scoped sampling-start correction. Its final definition is `wine-bow-refinement.json` (skirt start y=406, after eroded cloth begins at y=405); the original `donors.json` stays byte-identical for the other five assets and the retained initial audit trail. The original boards and clothing traces are unchanged.
