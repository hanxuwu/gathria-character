"""Publish and independently decode the three local Studio V7 corrections."""
import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

from studio_jaw_release import (
    ASSETS, FRAMES, REGISTRATION, ROOT, catalog, publish, read_json, sha, shirts, verify_archives,
)

OUT = ROOT / 'docs/kling-studio-detail-fit'
PREVIOUS = ROOT / 'docs/kling-studio-jaw-fit/catalog.json'
REGISTRY_SHA = 'b3477e001d543cb746bd2dc01d5277e1b1f2bc4483f98453edef8b6f79d6a671'


def inputs():
    assert sha(PREVIOUS) == 'e04c808ff8a95e9f718d7e7370f1084636534e36c8685639594709453fcaa25c'
    return {path: sha(ROOT / path) for path in (
        'docs/kling-studio-jaw-fit/catalog.json',
        'artwork/kling-studio-detail-fit/collar.json',
        'artwork/kling-studio-detail-fit/sleeve-root.json',
        'artwork/kling-studio-detail-fit/tail-sleeve.json',
        'scripts/studio_collar_fit.py', 'scripts/studio_root_fit.py', 'scripts/studio_tail_sleeve.py',
        'scripts/build-studio32-side.py', 'scripts/kling_side_authoring.py',
        'artwork/kling-side-expansion/templates/male.registration.json',
        'docs/kling-side-workspace/assets/male.source.zip',
    )}


def pairs():
    return shirts(PREVIOUS, '-v6', '-v7')


@lru_cache(maxsize=1)
def authoring():
    import importlib.util
    import studio_collar_fit as collar
    import studio_root_fit as root
    import studio_tail_sleeve as cuff
    spec = importlib.util.spec_from_file_location('detail_base', ROOT / 'scripts/build-studio32-side.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    ctx = base.load_context('male', registration_path=REGISTRATION)
    bank = base.Bank(ASSETS / 'studio32-side-chalk-sailor-v6.zip')
    passes = {}
    for label, fit, ids in [('collar', collar, collar.recipe['frameScope']),
                             ('root', root, root.recipe['frames']),
                             ('cuff', cuff, cuff.recipe['frameScope'])]:
        fit.initialize(ctx, bank)
        for fid in map(int, ids):
            assert fid in FRAMES and fid != 67
            passes.setdefault(fid, {})[label] = fit
    assert set(cuff.recipe['frameScope']) == {97, 98, 99}
    return base, ctx, passes


def revised(fid, patch, own, passes):
    """Read the same V6 input for each correction. Never sample another correction."""
    import numpy as np
    result, ownership = patch.copy(), own.copy()
    scope = np.zeros_like(own)
    counts = {}
    for label, fit in passes[fid].items():
        rgba, mask, change, metrics = fit.repair(fid, patch, own)
        assert not (scope & change).any(), (fid, label)
        assert np.array_equal(change, np.any(rgba != patch, axis=2) | (own != mask))
        if label != 'cuff':
            assert np.array_equal(mask, own) and np.all(rgba[:, :, 3][change] == 255)
            assert np.array_equal(rgba[:, :, 3], patch[:, :, 3])
        if label == 'collar':
            counts.update(metrics)
            assert sum(metrics.values()) == change.sum()
        elif label == 'cuff':
            counts['boundaryBlendPixels'] = metrics['boundaryBlendPixels']
            counts['cuffMaterialPixels'] = metrics['cuffMaterialPixels']
        counts[label+'Pixels'] = int(change.sum())
        scope |= change
        result[change], ownership[change] = rgba[change], mask[change]
    return result, ownership, scope, counts


def check_pixels(base, ctx, passes, before, after):
    import numpy as np
    from scipy import ndimage as nd
    old, new = base.Bank(before), base.Bank(after)
    records = []
    for fid in FRAMES:
        bp, bo = old.frame(fid)
        patch, own = new.frame(fid)
        if fid not in passes:
            assert np.array_equal(bp, patch) and np.array_equal(bo, own), (after.name, fid)
            continue
        rgba, mask, scope, counts = revised(fid, bp, bo, passes)
        assert np.array_equal(patch, rgba) and np.array_equal(own, mask), (after.name, fid)
        assert not (own & ~bo).any() and not patch[~own].any()
        protected = base.reviewed_protection(ctx, fid, old.manifest.get('handProtectionReviews', []))
        assert not (protected & scope).any() and not (scope & ~bo).any()
        released = bo & ~own
        alpha = own & (patch[:, :, 3] != bp[:, :, 3])
        if 'cuff' in passes[fid]:
            tank = ctx.masks(fid)['top']
            tank = tank | nd.binary_fill_holes(nd.binary_closing(tank, iterations=2))
            assert not ((released | alpha) & tank).any()
            assert alpha.sum() <= counts['boundaryBlendPixels']
            # Check the full arm beyond the cut, including the former wrist tip
            # above the cuff controls. It must remain connected to the torso.
            far_arm = slice(round(ctx.registered[fid]['points']['neck']['x']) + 35, None)
            for threshold in (-1, 0, 127):
                cloth = own & (patch[:, :, 3] > threshold)
                labels, n = nd.label(cloth, structure=np.ones((3, 3)))
                support = np.bincount(labels[tank], minlength=n+1)[1:]
                assert support.size and support.max() > 0
                torso = 1 + np.argmax(support)
                detached = cloth[:, far_arm] & (labels[:, far_arm] != torso)
                assert not detached.any(), (after.name, fid, threshold, int(detached.sum()))
        else:
            assert not released.any() and not alpha.any()
        visible = (scope & own) | (released & np.any(ctx.frames[fid] != bp, axis=2))
        if visible.any():
            records.append({'frameId': fid, **counts, 'releasedPixels': int(released.sum()),
                            'edgeAlphaPixels': int(alpha.sum()), 'changedPixels': int(visible.sum()),
                            'scopeSha256': base.sha(np.packbits(scope).tobytes())})
        else:
            assert not scope.any()
    released = {f['frameId']: f['releasedPixels'] for f in records if 'cuffPixels' in f}
    assert released[98] > released[99] > released[97] > 0, (after.name, released)
    return records


def build_one(args):
    tmp, before, target = args
    base, ctx, passes = authoring()
    bank = base.Bank(before)
    manifest = bank.manifest
    frames, owners = {}, {}
    for fid in FRAMES:
        patch, own = bank.frame(fid)
        if fid in passes:
            patch, own, _, _ = revised(fid, patch, own, passes)
        frames[fid], owners[fid] = patch, own
    path = tmp / target.name
    base.pack_reviewed(ctx, manifest.get('handProtectionReviews', []), target.stem,
                       manifest['name'].replace('领口修订', '细节修订'), 'top', frames, path,
                       manifest['provenance'] + ' V7 fits the collar, sleeve root and second-jump '
                       'cuff. See docs/kling-studio-detail-fit/README.md.',
                       owners, painting_mode='patch')
    proof = check_pixels(base, ctx, passes, before, path)
    row = {'id': target.stem, 'previousId': before.stem, 'slot': 'top',
           'url': '/' + str(target.relative_to(ROOT)), 'sha256': sha(path),
           'bytes': path.stat().st_size, 'frames': proof}
    print(target.stem, len(proof), 'poses', flush=True)
    return row


def build():
    bindings = inputs()
    with TemporaryDirectory() as staging:
        tmp = Path(staging)
        # Parallelize by shirt, preserving catalog order regardless of completion order.
        with ProcessPoolExecutor(max_workers=3) as pool:
            rows = list(pool.map(build_one, [(tmp, a, b) for a, b in pairs()]))
        assert inputs() == bindings
        release = {'inputsSha256': bindings, 'items': rows}
        for name, value in [('catalog', catalog(rows, PREVIOUS)), ('release', release)]:
            (tmp / f'{name}.json').write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
        publish(tmp, OUT)


def verify_detail_release(current=None, pixels=False):
    assert sha(OUT / 'release.json') == REGISTRY_SHA
    release = read_json(OUT / 'release.json')
    assert inputs() == release['inputsSha256']
    assert read_json(OUT / 'catalog.json') == catalog(release['items'], PREVIOUS)
    tools = authoring() if pixels else None
    return verify_archives(current, release, pairs(), OUT, tools, check_pixels)


def verify_receipts():
    """Cross-check release, runtime and real UI downloads for each individual style."""
    runtime = read_json(OUT / 'verification.json')
    browser = read_json(OUT / 'browser.json')
    assert runtime['releaseSha256'] == browser['releaseSha256'] == REGISTRY_SHA
    assert runtime['verifierSha256'] == sha(ROOT / 'scripts/verify-studio-jaw-fit.mjs')
    for file in ['scripts/verify-studio-jaw-ui.mjs', 'scripts/verify-studio-jaw-fit.mjs',
                 'docs/kling-studio-detail-fit/catalog.json', 'docs/kling-studio-detail-fit/release.json']:
        assert browser['inputsSha256'][file] == sha(ROOT / file)
    assert not browser['errors'] and browser['sourceNativeActions'] and browser['facing'] == 'right'
    assert browser['matchedOriginalLinks'] == len(browser['results']) == len(runtime['records']) == 16
    downloads = {r['id']: r for r in browser['results']}
    release = {r['id']: r for r in read_json(OUT / 'release.json')['items']}
    tops = {p['id']: p['selection']['top'] for g in read_json(OUT / 'catalog.json')['groups']
            if g['character'] == 'male' for p in g['presets']}
    poses = set()
    for record in runtime['records']:
        pngs = downloads.pop(record['id'])
        row = release.pop(tops[record['id']])
        ids = [f['frameId'] for f in row['frames']]
        poses.update(ids)
        assert 98 in ids and 67 not in ids
        assert record['changedPixels'] == sum(f['changedPixels'] for f in row['frames'])
        assert record['restoredSourcePixels'] == sum(f['releasedPixels'] for f in row['frames'])
        assert record['changedFrames'] == pngs['matchedPngs'] == len(ids)
        assert record['unchangedFrames'] == len(FRAMES) - len(ids)
        assert record['reportSha256'] == pngs['reportSha256']
        assert record['revisedPngsSha256'] == pngs['concatenatedPngSha256']
        assert pngs['guidesEnabledAndExcludedFromNativePng']
        assert [f['frameId'] for f in pngs['frames']] == ids
        assert all(f['action'] == 'jump' for f in pngs['frames'])
        assert record['revisedPngHashes'] == [f['pngSha256'] for f in pngs['frames']]
    assert not downloads and not release
    assert runtime['revisedFrameIds'] == browser['frameIds'] == sorted(poses)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', action='store_true')
    parser.add_argument('--pixels', action='store_true')
    parser.add_argument('--receipts', action='store_true')
    args = parser.parse_args()
    if args.build:
        build()
    if not args.build or args.pixels or args.receipts:
        items = verify_detail_release(pixels=args.pixels)
        if args.receipts:
            verify_receipts()
        print(json.dumps({'passed': True, 'archives': len(items), 'nativeFrames': len(FRAMES)*len(items),
                          'browserReceiptsChecked': args.receipts, 'pixelScopeChecked': args.pixels}))
