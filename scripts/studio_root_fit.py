"""Localized RGB-only sleeve-root texture alignment from the same native patch.

Source anatomy, cloth coverage, alpha and outer cuffs are immutable. Sampling
never leaves fully opaque owned cloth, and strong material/motif boundaries
are excluded from the blend rather than copied across the seam.
"""
import json
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

from kling_side_authoring import runtime_polygon_mask

ROOT = Path(__file__).resolve().parents[1]
CONTROLS = ROOT / 'artwork/kling-studio-detail-fit/sleeve-root.json'
recipe = json.loads(CONTROLS.read_text())
YY, XX = np.indices((768, 512))


def initialize(ctx, reference_bank):
    global CONTEXT, PROTECTED, GEOMETRY
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    CONTEXT, PROTECTED, GEOMETRY = ctx, {}, {}
    assert set(map(int, recipe['frames'])) == set(recipe['frameScope'])
    reviews = reference_bank.manifest.get('handProtectionReviews', [])
    for fid in map(int, recipe['frames']):
        protected = np.zeros((768, 512), bool)
        for region in ctx.registered[fid]['protected']:
            review = next((row for row in reviews if row['frameId'] == fid and row['label'] == region['label']), None)
            assert review is None or region['label'] != 'head'
            protected |= runtime_polygon_mask(review['polygon'] if review else region['polygon'])
        PROTECTED[fid] = protected
        controls = recipe['frames'][str(fid)]
        neck = ctx.registered[fid]['points']['neck']
        center = np.asarray(controls['center'], float) + [neck['x'], neck['y']]
        radius = np.asarray(controls['radius'], float)
        delta = np.asarray(controls['sampleOffset'], float)
        scale = float(controls.get('sampleScale', 1))
        # Include the target, all possible donor coordinates, and an eight
        # pixel guard for interpolation/ownership-boundary distance checks.
        lower = np.minimum(center-radius, center+delta-radius*scale)-8
        upper = np.maximum(center+radius, center+delta+radius*scale)+9
        x0, y0 = np.maximum(np.floor(lower).astype(int), [0, 0])
        x1, y1 = np.minimum(np.ceil(upper).astype(int), [512, 768])
        crop = np.s_[y0:y1, x0:x1]
        x, y = XX[crop], YY[crop]
        distance = np.sqrt(((x-center[0])/radius[0])**2 + ((y-center[1])/radius[1])**2)
        weight = np.clip((1-distance)/.3, 0, 1)
        weight = weight*weight*(3-2*weight)*controls['strength']
        sx = center[0] + (x-center[0])*scale + delta[0] - x0
        sy = center[1] + (y-center[1])*scale + delta[1] - y0
        GEOMETRY[fid] = crop, weight, sx, sy


def repair(fid, patch, own):
    revised, ownership = patch.copy(), own.copy()
    scope = np.zeros(own.shape, bool)
    metrics = {'frameId': fid, 'changedPixels': 0, 'rgbOnly': True,
               'ownershipExact': True, 'alphaExact': True,
               'protectedChangedPixels': 0, 'addedOwnership': 0,
               'releasedOwnership': 0, 'outsideScopeExact': True}
    controls = recipe['frames'].get(str(fid))
    if controls is None:
        return revised, ownership, scope, metrics
    neck = CONTEXT.registered[fid]['points']['neck']
    crop, weight, sx, sy = GEOMETRY[fid]
    local = patch[crop]
    safe = own[crop] & (local[:, :, 3] == 255) & ~PROTECTED[fid][crop]
    safe &= (XX[crop] < neck['x']-recipe['collarExclusionX'])
    interior = np.clip((nd.distance_transform_edt(safe)-2)/3, 0, 1)
    # All four bilinear neighbors must be immutable, opaque cloth pixels.
    donor_safe = nd.minimum_filter(safe.astype(np.uint8), size=3, mode='constant')
    valid_donor = nd.map_coordinates(donor_safe, [sy, sx], order=0, mode='constant') == 1
    sampled = np.stack([nd.map_coordinates(local[:, :, channel].astype(float), [sy, sx], order=1, mode='nearest') for channel in range(3)], axis=2)
    difference = np.max(np.abs(sampled-local[:, :, :3]), axis=2)
    material = np.clip((recipe['materialDeltaStop']-difference)/(recipe['materialDeltaStop']-recipe['materialDeltaFull']), 0, 1)
    amount = weight*interior*valid_donor*safe*material
    active = amount > 0
    revised[crop][:, :, :3][active] = np.rint(local[:, :, :3][active]*(1-amount[active,None]) + sampled[active]*amount[active,None]).astype(np.uint8)
    scope = np.any(revised != patch, axis=2)
    assert np.array_equal(revised[:, :, 3], patch[:, :, 3])
    assert np.array_equal(ownership, own)
    assert not (scope[crop] & ~safe).any()
    assert np.array_equal(revised[~scope], patch[~scope])
    assert not revised[~ownership].any()
    y, x = np.where(scope)
    metrics.update(changedPixels=int(scope.sum()),
                   maxChannelDelta=int(np.max(np.abs(revised.astype(int)-patch.astype(int)))),
                   changedBounds=None if not len(x) else [int(x.min()), int(y.min()), int(x.max())+1, int(y.max())+1])
    return revised, ownership, scope, metrics
