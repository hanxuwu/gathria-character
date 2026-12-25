"""Fit the clamped upper collar inside the current shirt without borrowing another pose."""
import json
from pathlib import Path

import numpy as np
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[1]
CONTROLS = ROOT / 'artwork/kling-studio-detail-fit/collar.json'
recipe = json.loads(CONTROLS.read_text())


def ramp(value):
    t = np.clip(value, 0, 1)
    return t*t*(3 - 2*t)


def initialize(ctx, reference_bank):
    global POSES
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    POSES = {}
    keys, slopes = np.asarray(recipe['sweepByFrame']).T
    assert set(map(int, recipe['farOverlap'])) <= set(recipe['frameScope'])
    for fid in recipe['frameScope']:
        neck = ctx.registered[fid]['points']['neck']
        nx, ny = round(neck['x']), round(neck['y'])
        box = np.s_[ny-39:ny+20, nx-40:nx+49]
        tank = ctx.masks(fid)['top'][box]
        y, x = np.mgrid[-39:20, -40:49]
        # Pin the collar base, its turned-down stripes and the opposite lapel.
        rise = np.maximum(0, -y-4)
        shift = np.interp(fid, keys, slopes)*rise*ramp((x+34)/16)*ramp((20-x)/16)
        taps = (y + 39 + shift*1.12, x + 40 + shift)
        POSES[fid] = box, tank, taps, ramp((y+33)/9), recipe['farOverlap'].get(str(fid))


def restore_shoulder(rgb, opaque, tank, bounds):
    """Continue the same sleeve across the rectangular torso overprint outside the tank."""
    left, top, right, bottom = bounds
    cols = np.arange(left+40, right+41)
    rows = np.arange(top+39, bottom+40)
    cloth = opaque & ~tank
    ends = []
    for row in [rows[0]-1, rows[-1]+1]:
        anchors = np.flatnonzero(cloth[row] & (np.arange(cloth.shape[1]) >= left+39))
        nearest = anchors[np.argmin(np.abs(cols[:, None]-anchors), axis=1)]
        assert np.max(abs(nearest-cols)) <= 6, bounds
        ends.append(rgb[row, nearest].astype(float))
    t = ((rows-rows[0]+1)/(len(rows)+1))[:, None, None]
    sleeve = ends[0]*(1-t) + ends[1]*t
    roi = np.ix_(rows, cols)
    rgb[roi] = np.where(cloth[roi][:, :, None], np.rint(sleeve), rgb[roi])


def repair(fid, patch, own):
    result = patch.copy()
    scope = np.zeros_like(own)
    if fid not in POSES:
        return result, own, scope, {}
    box, tank, taps, feather, overlap = POSES[fid]
    opaque = own[box] & (patch[box][:, :, 3] == 255)
    domain = opaque & nd.binary_dilation(tank, iterations=3)
    distance = nd.distance_transform_edt(domain)
    # A partial interpolation footprint at the neck could sample skin or padding.
    supported = nd.map_coordinates(domain.astype(float), taps, order=1) >= 1-1e-9
    weight = feather*ramp(distance/3)*ramp((nd.map_coordinates(distance, taps, order=1)-1)/1.2)
    weight[~supported] = 0
    rgb = result[box][:, :, :3]
    for channel in range(3):
        plane = rgb[:, :, channel].astype(float)
        fitted = nd.map_coordinates(plane, taps, order=1)
        rgb[:, :, channel] = np.rint(plane + weight*(fitted-plane))
    sweep = np.any(rgb != patch[box][:, :, :3], axis=2)
    if overlap:
        restore_shoulder(rgb, opaque, tank, overlap)
    scope[box] = np.any(rgb != patch[box][:, :, :3], axis=2)
    assert not (scope[box] & ~opaque).any()
    return result, own, scope, {'sweepPixels': int(sweep.sum()),
                                'overlapPixels': int(scope.sum()-sweep.sum())}
