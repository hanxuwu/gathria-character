#!/usr/bin/env python3
"""Fit generated dress cloth on an immutable reviewed female garment bank.

The masks below delimit donor cloth, never draw substitute garment silhouettes.
Only RGB of already-owned, nontransparent reviewed cloth changes. All alpha, masks,
atlas geometry, source bindings and original exposed character pixels are exact.
"""
import argparse
from functools import lru_cache
import io
import json
from pathlib import Path
import zipfile

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

from kling_wardrobe_common import ROOT, load_source, sha, json_bytes, png_bytes

SOURCE = None
OUT = None
SPEC = {}
BASE = None
REGISTRATION = ROOT / 'docs/kling-wardrobe/registration/female.json'
YY, XX = np.indices((1056, 704), dtype=np.float32)
KEYS = [0, 35, 51, 55, 58, 63, 78, 86, 89, 90, 95, 99, 102, 104, 109, 112]


def polygon(points, size):
    im = Image.new('L', size)
    ImageDraw.Draw(im).polygon([tuple(p) for p in points], fill=255)
    return np.asarray(im) > 0


@lru_cache(maxsize=6)
def texture(item, region):
    """Keep real painted cloth; pad only unpainted donor space with plain cloth."""
    definition = SPEC['items'][item]
    image = np.asarray(Image.open(SOURCE / definition.get('image', SPEC.get('image'))).convert('RGBA'))
    rgb = image[:, :, :3].astype(np.float32)
    definition = SPEC['items'][item]
    inside = polygon(definition[region], (image.shape[1], image.shape[0]))
    inside &= image[:, :, 3] > 220
    # Explicit cloth-only trace; warm cream/apricot pixels are never classified
    # as skin. A one-pixel erosion stays inside painted side ink and avoids a
    # generated antialias pixel from the adjacent body.
    inside = nd.binary_erosion(inside, iterations=1)
    plain = np.zeros(inside.shape, bool)
    traces = definition.get('paddingPolygons', {}).get(region, [definition['plain']])
    for trace in traces:
        plain |= polygon(trace, (image.shape[1], image.shape[0]))
    plain &= inside
    assert plain.sum() > 20 and inside.any(), (item, region, 'Padding must lie inside traced cloth')
    nearest = nd.distance_transform_edt(~plain, return_distances=False, return_indices=True)
    padded = nd.gaussian_filter(rgb[tuple(nearest)], sigma=(3, 3, 0))
    padded[inside] = rgb[inside]
    return padded, inside


def sample(item, region, sx, sy):
    field, _ = texture(item, region)
    return np.stack([nd.map_coordinates(field[:, :, c], [sy, sx], order=1, mode='nearest') for c in range(3)], axis=2)


def paint_controls(own, points):
    """Calibrate cloth to the visible neckline; never move source landmarks."""
    rows, _ = np.where(own)
    profile = np.min(np.where(own, YY, 2000), axis=0)
    near, far = points['nearShoulder'], points['farShoulder']
    wl, wr = points['waistLeft'], points['waistRight']
    expected = (near['x'] + far['x']) / 2 + 25
    shoulder = min(near['y'], far['y'])
    eligible = (np.arange(704) > expected - 36) & (np.arange(704) < expected + 36)
    eligible &= (profile > rows.min() + 15) & (profile < min(shoulder + 85, (wl['y'] + wr['y']) / 2 - 40))
    if eligible.any():
        lowest = float(profile[eligible].max())
        dip_x = float(np.median(np.where(eligible & (profile >= lowest - 2))[0]))
    else:
        # Source guides remain frozen. This fallback only selects paint UV.
        lowest = max(float(rows.min()) + 25, float(points['neck']['y']) + 18)
        dip_x = float(points['neck']['x'])
    return {'top': float(rows.min()), 'dipX': dip_x, 'dipY': lowest}


def paint_frame(item, original, base, owned, points, tank, shorts):
    d = SPEC['items'][item]
    active = owned & (base[:, :, 3] > 0)
    wl, wr = points['waistLeft'], points['waistRight']
    slope = np.clip((wr['y'] - wl['y']) / max(1, wr['x'] - wl['x']), -.48, .48)
    center = (wl['x'] + wr['x']) / 2
    waist_y = wl['y'] + (XX - wl['x']) * slope + 7
    # Raised-collar owned pixels lie outside the original tank mask. Their
    # upper-chest position makes them bodice cloth, not skirt side overlaps.
    raised_limit = points['neck']['y'] + .55 * (waist_y - points['neck']['y'])
    raised_bodice = active & ~tank & (YY < raised_limit)
    bodice = active & (tank | raised_bodice)
    assert bodice.any()
    controls = paint_controls(bodice, points)
    top, dip_y, dip_x = controls['top'], controls['dipY'], controls['dipX']
    lower = np.clip((YY - dip_y) / np.maximum(45, waist_y - dip_y), 0, 1)
    upper = np.clip((YY - top) / max(20, dip_y - top), 0, 1)
    donor_dip_x, donor_dip_y = d['neckDip']
    donor_waist_x = (d['waist'][0] + d['waist'][1]) / 2
    ty = np.where(YY < dip_y, d['neckTop'] + upper * (donor_dip_y - d['neckTop']), donor_dip_y + lower * (d['waist'][2] - donor_dip_y))
    target_center = dip_x * (1 - lower) + center * lower
    tx = donor_dip_x * (1 - lower) + donor_waist_x * lower + (XX - target_center) / max(110, wr['x'] - wl['x']) * d['torsoWidth']
    # Lower bodice extension must use adjacent real donor cloth rather than
    # a flat plain-padding color outside the drawn torso. Keep neckline gaps
    # on the explicit safe padding field; only reflect below the neckline dip.
    _, torso_inside = texture(item, 'torso')
    _, donor_cols = np.indices(torso_inside.shape)
    torso_left = np.min(np.where(torso_inside, donor_cols, 100000), axis=1).astype(float)
    torso_right = np.max(np.where(torso_inside, donor_cols, -1), axis=1).astype(float)
    torso_valid = torso_right >= torso_left
    torso_rows = np.arange(torso_inside.shape[0])
    torso_left = np.interp(torso_rows, torso_rows[torso_valid], torso_left[torso_valid])
    torso_right = np.interp(torso_rows, torso_rows[torso_valid], torso_right[torso_valid])
    torso_l = np.interp(ty, torso_rows, torso_left) + 2
    torso_r = np.interp(ty, torso_rows, torso_right) - 2
    torso_span = np.maximum(1, torso_r - torso_l)
    torso_reflected = np.mod(tx - torso_l, 2 * torso_span)
    safe_tx = torso_l + np.where(torso_reflected <= torso_span, torso_reflected, 2 * torso_span - torso_reflected)
    tx = np.where(ty > donor_dip_y + 8, safe_tx, tx)
    top_color = sample(item, 'torso', tx, ty)
    # Small amount of native, pose-specific cloth shading; no source anatomy is
    # sampled as a replacement drawing. New collar/buttons/pockets remain art.
    lum = original[:, :, :3].astype(np.float32) @ np.asarray([.2126, .7152, .0722], np.float32)
    light = np.clip(lum / max(1, float(np.median(lum[bodice]))), .45, 1.35)
    top_color *= (.86 + .14 * light)[:, :, None]

    # Use the released waist/hip fitting coordinates but retain the reviewed baseline silhouette.
    # The target inherits its cut from Core Ivory V2; new donor skirts
    # contribute only their broad folds, painted pocket/sash/hem details.
    sy, sx = np.where(shorts)
    waist = (wl['y'] + wr['y']) / 2 + 7
    length = max(85, min(waist + 175, 984) - waist)
    hip_center = float(sx.min() + sx.max()) / 2
    shoulders = (points['nearShoulder']['x'] + points['farShoulder']['x']) / 2
    shift = np.clip((hip_center - center) * 1.5 + (center - shoulders) * .12, -55, 55)
    raw_v = (YY - waist - slope * (XX - center)) / (length - slope * (XX - center))
    v = np.clip(raw_v, 0, 1)
    # Old skirt overlap rises slightly above the shared waist. Reflect a short
    # adjacent-cloth interval there instead of freezing every pixel to one row.
    cloth_v = np.clip(np.where(raw_v < 0, -raw_v * .35, raw_v), 0, 1)
    short_v = v[sy, sx]
    width = max(135, wr['x'] - wl['x'] + 12, float(np.max(2 * abs(sx - center - shift * short_v) / (1 + .88 * short_v))) * 1.055 + 4)
    target_width = width * (1 + .88 * v)
    target_center = center + shift * v
    left, right, donor_top = d['waist']
    hem_left, hem_right, donor_bottom = d['sourceHem']
    donor_width = (right - left) * (1 - v) + (hem_right - hem_left) * v
    donor_center = (left + right) / 2 * (1 - v) + (hem_left + hem_right) / 2 * v
    skirt_x = (XX - target_center) / target_width * donor_width + donor_center
    # The bodice supplies the waistband. Skirt-only side cloth starts below
    # that band, so the fixed reviewed waist overlap cannot become floating belt ends.
    skirt_start = donor_top + d.get('skirtTopInset', 2)
    skirt_y = skirt_start + cloth_v * (donor_bottom - skirt_start - 2)
    if 'hemLine' in d:
        # Painted edging follows the reviewed target hem rather than disappearing
        # where the donor curved hem differs from the frozen bank.
        bottom_rows = np.max(np.where(active & (base[:, :, 3] > 127), YY, -1), axis=0)
        good = bottom_rows > waist + 50
        target_hem = np.interp(np.arange(704), np.where(good)[0], bottom_rows[good])
        hem_raw_v = (YY - waist_y) / np.maximum(60, target_hem[None, :] - waist_y)
        hem_v = np.clip(np.where(hem_raw_v < 0, -hem_raw_v * .35, hem_raw_v), 0, 1)
        line = np.asarray(d['hemLine'])
        source_hem = np.interp(skirt_x, line[:, 0], line[:, 1]) - 2
        skirt_y = skirt_start + hem_v * (source_hem - skirt_start)
    # Skirt-only overlap follows the real cloth below each defined waistband.
    skirt_only = active & ~tank & ~raised_bodice
    # No donor_top+25 floor: it stretched a printed row into a rigid bar.
    # Complete only narrow donor-boundary sampling with adjacent painted cloth,
    # not the flat plain torso field. This keeps upper skirt overlaps textured.
    _, skirt_inside = texture(item, 'skirt')
    donor_yy, donor_xx = np.indices(skirt_inside.shape)
    row_left = np.min(np.where(skirt_inside, donor_xx, 100000), axis=1).astype(float)
    row_right = np.max(np.where(skirt_inside, donor_xx, -1), axis=1).astype(float)
    valid_rows = row_right >= row_left
    rows = np.arange(skirt_inside.shape[0])
    row_left = np.interp(rows, rows[valid_rows], row_left[valid_rows])
    row_right = np.interp(rows, rows[valid_rows], row_right[valid_rows])
    left_sample = np.interp(skirt_y, rows, row_left) + 2
    right_sample = np.interp(skirt_y, rows, row_right) - 2
    # Complete occluded/outside donor width by reflecting real adjacent cloth.
    # Clamping to a single boundary column stretched motifs into horizontal bars.
    span = np.maximum(1, right_sample - left_sample)
    reflected = np.mod(skirt_x - left_sample, 2 * span)
    skirt_x = left_sample + np.where(reflected <= span, reflected, 2 * span - reflected)
    lower_color = sample(item, 'skirt', skirt_x, skirt_y)
    blend = np.clip((YY - waist_y + 2) / 5, 0, 1)
    blend[skirt_only] = 1
    blend[raised_bodice] = 0
    color = top_color * (1 - blend[:, :, None]) + lower_color * blend[:, :, None]
    # Exact reviewed contour ink, only along the already-owned cloth edge.
    base_lum = base[:, :, :3].astype(np.float32) @ np.asarray([.2126, .7152, .0722], np.float32)
    boundary = active & (nd.distance_transform_edt(active) <= 1.5) & (base_lum < 60)
    color[boundary] = base[boundary, :3]
    result = base.copy()
    result[active, :3] = np.rint(np.clip(color[active], 0, 255)).astype(np.uint8)
    assert np.array_equal(result[:, :, 3], base[:, :, 3])
    assert np.array_equal(result[~active], base[~active])
    controls.update(raisedBodicePixels=int(raised_bodice.sum()),
                    raisedBodiceSkirtBlendPixels=int((raised_bodice & (blend > 0)).sum()))
    assert controls['raisedBodiceSkirtBlendPixels'] == 0
    return result, controls


def contact(images, path):
    columns = 4
    sheet = Image.new('RGB', (352 * columns, 550 * ((len(images) + columns - 1) // columns)), '#eee9df')
    draw = ImageDraw.Draw(sheet)
    for i, (fid, rgba) in enumerate(images):
        image = Image.fromarray(rgba).resize((352, 528), Image.Resampling.LANCZOS)
        x, y = i % columns * 352, i // columns * 550
        sheet.paste(image, (x, y + 22), image)
        draw.text((x + 10, y + 5), f'OFFLINE donor fit / native pose {fid} / 0.5x', fill='#344b3f')
    sheet.save(path)



def main():
    global SOURCE, OUT, SPEC, BASE
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--definitions', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--assets', type=Path, required=True)
    parser.add_argument('--prototype', action='store_true')
    parser.add_argument('--item')
    args = parser.parse_args()
    definitions = args.definitions.resolve()
    SOURCE, OUT = definitions.parent, args.output.resolve()
    SPEC = json.loads(definitions.read_text())
    BASE = ROOT / SPEC.get('sourceTemplate', 'docs/core-look-continuity/neckline/assets/core-ivory-finished-collar-v2.zip')
    assets = args.assets.resolve()
    OUT.mkdir(parents=True, exist_ok=True)
    assets.mkdir(parents=True, exist_ok=True)
    source, source_manifest, _, frames = load_source('female')
    registration = REGISTRATION.read_bytes()
    records = {r['frameId']: r for r in json.loads(registration)['frames']}
    with zipfile.ZipFile(BASE) as archive:
        assert archive.testzip() is None
        original_files = {name: archive.read(name) for name in archive.namelist()}
    manifest = json.loads(original_files['manifest.json'])
    assert sha(source) == manifest['sourceSha256']
    assert sha(registration) == manifest['registrationSha256']
    assert set(records) == {f['frameId'] for f in manifest['frames']} == set(frames)
    source_hash, base_hash = sha(source), sha(BASE.read_bytes())
    report = {'format': 'gathria-capsule24-female-fitted-cloth', 'version': 1,
              'sourceSha256': source_hash, 'sourceTemplate': str(BASE.relative_to(ROOT)),
              'sourceTemplateSha256': base_hash, 'definitions': str(definitions.relative_to(ROOT)),
              'definitionsSha256': sha(definitions.read_bytes()), 'registrationSha256': sha(registration),
              'generatorSha256': sha(Path(__file__).read_bytes()), 'prototype': args.prototype,
              'necklinePermissionProfile': manifest.get('necklinePermissionProfile'), 'items': []}
    selected = [args.item] if args.item else list(SPEC['items'])
    assert all(item in SPEC['items'] for item in selected)
    release_path = OUT / 'release.json'
    release = json.loads(release_path.read_text()) if release_path.exists() else {
        'version': 1, 'group': SPEC['group'], 'character': 'female', 'items': []}
    with zipfile.ZipFile(ROOT / 'docs/kling-wardrobe/templates/female.wardrobe-template.zip') as template:
        assert template.read('registration.json') == registration
        for item in selected:
            definition = SPEC['items'][item]
            donor_path = SOURCE / definition.get('image', SPEC.get('image'))
            donor_hash = sha(donor_path.read_bytes())
            texture.cache_clear()
            pages = [np.asarray(Image.open(io.BytesIO(original_files[p['file']])).convert('RGBA')).copy() for p in manifest['pages']]
            masks = [np.asarray(Image.open(io.BytesIO(original_files[p['maskFile']])).convert('RGBA'))[:, :, 3] > 0 for p in manifest['pages']]
            images, audit = [], []
            target = assets / f'{item}.zip'
            if not args.prototype:
                assert not target.exists(), f'Preserve frozen bank; use fresh output path: {target}'
            for entry in manifest['frames']:
                fid, page = entry['frameId'], entry['page']
                if args.prototype and fid not in KEYS:
                    continue
                r, o = entry['rect'], entry['offset']
                crop = np.s_[r['y']:r['y'] + r['height'], r['x']:r['x'] + r['width']]
                dest = np.s_[o['y']:o['y'] + r['height'], o['x']:o['x'] + r['width']]
                base = np.zeros((1056, 704, 4), np.uint8)
                own = np.zeros((1056, 704), bool)
                base[dest] = pages[page][crop]
                own[dest] = masks[page][crop]
                tank, shorts = [np.asarray(Image.open(io.BytesIO(template.read(f'masks/{fid:03}/{name}.png')))) > 0 for name in ('tank', 'shorts')]
                patch, controls = paint_frame(item, frames[fid], base, own, records[fid]['points'], tank, shorts)
                pages[page][crop] = patch[dest]
                changed = np.any(patch != base, axis=2)
                assert not (changed & ~own).any()
                assert np.array_equal(patch[:, :, 3], base[:, :, 3])
                composed = frames[fid].copy()
                composed[own] = patch[own]
                assert np.array_equal(composed[~own], frames[fid][~own])
                audit.append({'frameId': fid, 'changedOwnedRgbPixels': int(changed.sum()),
                              'alphaChanges': 0, 'ownershipChanges': 0, 'sourceOutsideOwnershipChanges': 0,
                              'rgbaSha256': sha(patch.tobytes()), 'composedSha256': sha(composed.tobytes()),
                              'ownershipSha256': sha(own.tobytes()), 'paintControls': controls})
                if fid in KEYS:
                    images.append((fid, composed))
                    if fid in (0, 55, 86, 90, 102, 109):
                        Image.fromarray(composed).save(OUT / f'{item}-{fid:03}-offline.png')
            contact(images, OUT / f'{item}-contact.png')
            result = {'id': item, 'name': definition['name'], 'cnName': definition['cnName'],
                      'donor': {'file': str(donor_path.relative_to(ROOT)), 'sha256': donor_hash}, 'frames': audit}
            if not args.prototype:
                assert len(audit) == 96
                files = original_files.copy()
                for i, page in enumerate(manifest['pages']):
                    files[page['file']] = png_bytes(pages[i])
                    assert files[page['maskFile']] == original_files[page['maskFile']]
                updated = json.loads(original_files['manifest.json'])
                updated.update(id=item, name=definition['name'])
                updated['provenance'] = (
                    f'New OpenAI generated clothing donor 2026-12-02 {donor_path.relative_to(ROOT)} SHA256 {donor_hash}; '
                    f'cloth-only polygons and sampling controls {definitions.relative_to(ROOT)} SHA256 {report["definitionsSha256"]}. '
                    f'RGB-only derivative of immutable reviewed bank {BASE.relative_to(ROOT)} SHA256 {base_hash}. '
                    'Generated faces, bodies, arms, hands, shoes and background are discarded. '
                    'Every ownership mask, alpha byte, source binding, native pose, atlas geometry and neckline permission profile remains exact. '
                    'Existing raised collar pixels above the registered waist sample bodice cloth even outside the original tank mask. '
                    'Plain neighboring generated cloth completes hidden donor material; it is authored completion, not extracted video. '
                    'New painted details on the existing sleeveless A-line cut, not a new silhouette or cloth simulation. '
                    'scripts/capsule24-female-common.py.')
                files['manifest.json'] = json_bytes(updated)
                with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
                    for name, value in sorted(files.items()):
                        info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                        info.compress_type = zipfile.ZIP_DEFLATED
                        archive.writestr(info, value)
                with zipfile.ZipFile(target) as archive:
                    assert archive.testzip() is None
                    actual = json.loads(archive.read('manifest.json'))
                    for key in manifest:
                        if key not in ('id', 'name', 'provenance'):
                            assert actual[key] == manifest[key], (item, key)
                    for spec in manifest['pages']:
                        before = np.asarray(Image.open(io.BytesIO(original_files[spec['file']])).convert('RGBA'))
                        after = np.asarray(Image.open(io.BytesIO(archive.read(spec['file']))).convert('RGBA'))
                        assert np.array_equal(before[:, :, 3], after[:, :, 3])
                        assert archive.read(spec['maskFile']) == original_files[spec['maskFile']]
                result.update(file=str(target.relative_to(ROOT)), sha256=sha(target.read_bytes()), bytes=target.stat().st_size)
                preset = {'id': definition.get('presetId', item.removesuffix('-v1')),
                          'name': '新套装 · ' + definition['cnName'],
                          'selection': {'top': None, 'bottom': None, 'fullBody': item, 'shoes': definition.get('shoes')}}
                assert preset['id'].startswith('capsule24-')
                release['items'] = [old for old in release['items'] if old['id'] != item]
                release['items'].append({k: result[k] for k in ('id', 'name', 'cnName', 'file', 'sha256', 'bytes', 'donor')})
                release['items'][-1].update(sourceTemplate=str(BASE.relative_to(ROOT)),
                    sourceTemplateSha256=base_hash, preset=preset,
                    review=str((OUT / 'README.md').relative_to(ROOT)),
                    nativeFrames=96, ownershipAndAlphaExact=True,
                    necklinePermissionProfile=manifest.get('necklinePermissionProfile'))
                release_path.write_text(json.dumps(release, indent=2, ensure_ascii=False) + '\n')
            report['items'].append(result)
            report_file = OUT / (('prototype-' if args.prototype else 'asset-') + item + '-audit.json')
            report_file.write_text(json.dumps({**report, 'items': [result]}, indent=2, ensure_ascii=False) + '\n')
            print(json.dumps({'item': item, 'poses': len(audit), 'prototype': args.prototype, 'bytes': result.get('bytes')}), flush=True)
    assert sha(BASE.read_bytes()) == base_hash
    assert sha((ROOT / 'docs/kling-motion/exports/female.character.zip').read_bytes()) == source_hash


if __name__ == '__main__':
    main()
