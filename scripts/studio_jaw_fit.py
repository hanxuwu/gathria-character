"""Restore original jaw pixels and release reviewed detached garment fragments.

This pass uses fixed, source-bound contour controls. It never samples a donor,
paints skin, changes retained cloth RGB, or modifies registration/protection.
"""
import json
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

from kling_side_authoring import runtime_polygon_mask

ROOT = Path(__file__).resolve().parents[1]
CONTROLS = ROOT / 'artwork/kling-studio-jaw-fit/controls.json'
recipe = json.loads(CONTROLS.read_text())
YY, XX = np.indices((768, 512))


def initialize(ctx, reference_bank):
    global CONTEXT, MASKS
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    active = (set(map(int, recipe['jawLowerBoundary'])) |
              set(recipe['sourceSilhouetteFrames']) |
              set(map(int, recipe['loosePieces'])))
    assert active == set(recipe['frameScope'])
    CONTEXT, MASKS = ctx, {}
    reviews = reference_bank.manifest.get('handProtectionReviews', [])
    for fid in active:
        source = ctx.frames[fid]
        protected = np.zeros((768, 512), bool)
        for region in ctx.registered[fid]['protected']:
            review = next((r for r in reviews if r['frameId'] == fid and
                           r['label'] == region['label']), None)
            assert review is None or region['label'] != 'head'
            protected |= runtime_polygon_mask(review['polygon'] if review else region['polygon'])
        protected &= source[:, :, 3] > 0
        raw_tank = ctx.masks(fid)['top']
        tank = raw_tank | nd.binary_fill_holes(nd.binary_closing(raw_tank, iterations=2))
        MASKS[fid] = (protected, tank)


def repair(fid, patch, own):
    revised, ownership = patch.copy(), own.copy()
    scope = np.zeros(own.shape, bool)
    metrics = {
        'frameId': fid, 'changedPixels': 0, 'rawRgbaChangedPixels': 0,
        'releasedOwnership': 0, 'addedOwnership': 0,
        'jawRestoredPixels': 0, 'detachedRestoredPixels': 0,
        'sourceAlphaMatchedEdgePixels': 0, 'protectedChangedPixels': 0,
        'sourceTankChangedPixels': 0, 'retainedRgbExact': True,
        'outsideScopeExact': True,
    }
    if fid not in MASKS:
        return revised, ownership, scope, metrics
    source = CONTEXT.frames[fid]
    neck = CONTEXT.registered[fid]['points']['neck']
    nx, ny = neck['x'], neck['y']
    protected, tank = MASKS[fid]
    safe = own & ~protected & ~tank
    jaw = np.zeros(own.shape, bool)
    pieces = np.zeros(own.shape, bool)
    points = recipe['jawLowerBoundary'].get(str(fid))
    if points:
        points = np.asarray(points, float)
        curve = np.interp(XX[0], points[:, 0], points[:, 1])
        jaw = (safe & (XX >= points[0, 0]) & (XX <= points[-1, 0]) &
               (YY <= curve[None, :]) & (YY >= ny - 45))
    for left, top, right, bottom in recipe['loosePieces'].get(str(fid), []):
        box = (XX >= left) & (XX < right) & (YY >= top) & (YY < bottom)
        part = own & box
        assert not (part & ~safe).any(), (fid, 'Loose piece touches protected/source tank')
        # These boxes isolate whole existing 8-connected garment islands;
        # fail rather than cut a newly connected piece of valid cloth.
        boundary = nd.binary_dilation(part, structure=np.ones((3, 3), bool)) & own & ~part
        assert not boundary.any(), (fid, 'Loose-piece box cuts connected cloth')
        pieces |= part
    released = jaw | pieces
    alpha = np.zeros(own.shape, bool)
    if fid in recipe['sourceSilhouetteFrames']:
        left, top, right, bottom = recipe['neckRelativeBounds']
        roi = (XX >= nx + left) & (XX < nx + right) & (YY >= ny + top) & (YY < ny + bottom)
        alpha = safe & roi & (source[:, :, 3] < patch[:, :, 3]) & ~released
        revised[:, :, 3][alpha] = source[:, :, 3][alpha]
        released |= alpha & (source[:, :, 3] == 0)
    ownership[released] = False
    revised[released] = 0
    raw_changed = np.any(revised != patch, axis=2)
    scope = raw_changed | (ownership != own)
    assert not (scope & protected).any() and not (scope & tank).any()
    assert np.array_equal(revised[~scope], patch[~scope])
    assert np.array_equal(revised[:, :, :3][ownership], patch[:, :, :3][ownership])
    assert not revised[~ownership].any() and not (ownership & ~own).any()
    metrics.update(
        changedPixels=int(scope.sum()), rawRgbaChangedPixels=int(raw_changed.sum()),
        releasedOwnership=int(released.sum()), jawRestoredPixels=int(jaw.sum()),
        detachedRestoredPixels=int(pieces.sum()),
        sourceAlphaMatchedEdgePixels=int((alpha & ~released).sum()),
    )
    return revised, ownership, scope, metrics
