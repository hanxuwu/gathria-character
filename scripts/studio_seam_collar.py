"""Preserve the existing collar after rejecting two fitting candidates.

The visible source-skin opening is not missing cloth. Continuing the historical
torso UV above its clamp either crosses donor support or bends authored collar
motifs. The reviewed horizontal-only alternative also broke a thin seam. Keep
the combine API explicit, with an empty released scope and exact incoming data.
The source-bound review and rejected examples live in collar-controls.json.
"""
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CONTROLS = ROOT / 'artwork/kling-studio-seam-finish/collar-controls.json'
recipe = json.loads(CONTROLS.read_text())


def initialize(ctx, reference_bank):
    assert recipe['status'] == 'rejected-no-collar-release'
    assert recipe['frameScope'] == []
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    excluded = recipe['excludedSourceSkin']
    fid = excluded['frameId']
    _, own = reference_bank.frame(fid)
    for pixel in excluded['samples']:
        x, y = pixel['x'], pixel['y']
        assert ctx.frames[fid][y, x].tolist() == pixel['sourceRgba']
        assert ctx.masks(fid)['skin'][y, x] and not own[y, x]


def repair(row, donor, fid, patch, own):
    # Deliberately do not sample or extrapolate the donor. An empty domain makes
    # this preservation decision inspectable in each released frame's audit.
    scope = np.zeros(own.shape, bool)
    metrics = {
        'frameId': fid,
        'changedPixels': 0,
        'addedOwnership': 0,
        'releasedOwnership': 0,
        'protectedChangedPixels': 0,
        'sourceSkinOutsideOwnershipChangedPixels': 0,
        'alphaExact': True,
        'scopePixels': 0,
        'method': 'preserve-collar-after-rejected-fitting-candidates',
        'decision': recipe['status'],
    }
    return patch.copy(), own.copy(), scope, metrics
