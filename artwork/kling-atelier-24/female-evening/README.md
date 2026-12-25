# Atelier24 female evening cloth donors

Six new garment concepts were generated on 2026-12-02 with OpenAI image generation. The approved female Kling reference guided the compact proportions, right-facing three-quarter view and painted cartoon finish. These are garment-only donor sheets: no generated character, face, skin, limbs or shoes enters the result.

| Design | New painted construction and motifs |
| --- | --- |
| Emerald velvet | Emerald leaf applique, oval gem brooch, broad velvet folds, gold-edged belt and leafy skirt panels |
| Ivory lace | Opaque ivory floral chest panel, pearl buttons, complete flower waist ornament and large floral lace hem |
| Sapphire Art Deco | Blue satin, angular fan and chevron panels, diamond buckle and double gold hem |
| Plum orchid | Asymmetric large orchids, plum seams, violet sash and an oval ivory ornament |
| Black gold baroque | Broad gold acanthus scrolls on charcoal cloth, ruby chest jewel and floral waist clasp |
| Blush ballet | Crossed painted satin bands, dusty-rose flat waist bow, broad pink pleats and large petal applique |

The two original PNG copies, exact prompts, reference/source hashes and original generated-image locations are recorded in `provenance.json`. `donors.json` is the authoritative manual cloth trace and sampling definition. Individual `*-cloth-trace.png` files and `cloth-trace-overview.png` show the chosen painted fabric, excluding the garment's inner armhole/neck lining where possible. These polygons select source material; they do not create a new runtime silhouette.

The full waist ornament belongs to the bodice texture. Skirt sampling starts inside the one-pixel-eroded cloth below the completed belt; the Atelier wrapper asserts this before every build. This avoids sampling a brighter padding row at the waist, as occurred in an early unpublished Wine prototype from the prior collection.

Runtime RGB is fitted onto the reviewed `core-ivory-finished-collar-v2` bank using a read-only import of the frozen capsule fitter. All existing masks, alpha, atlas rectangles, registrations, source frames and collar permissions remain unchanged. New painted detail does not imply a new sleeve length, 3D garment cut or cloth simulation. Occluded source widths are completed from adjacent painted cloth, including reflection within safe cloth rows; this is authored texture completion, not an extraction of hidden video layers.
