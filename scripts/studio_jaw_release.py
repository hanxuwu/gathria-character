"""Additive Studio V6 release. Verify every native patch against its pinned V5 predecessor."""
import argparse
import hashlib
import importlib.util
import json
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs/kling-studio-jaw-fit'
PREVIOUS = ROOT / 'docs/kling-studio-seam-finish/catalog.json'
REGISTRATION = ROOT / 'artwork/kling-side-expansion/templates/male.registration.json'
ASSETS = ROOT / 'docs/kling-studio-side/assets/male'
FRAMES = tuple(range(107))
POSES = (68, 70, *range(80, 88), 102, 103)
REGISTRY_SHA = 'cae5927aebbc4681a1d829f42ed4f51eb9b4d9f1f067f9063f3d5f6d6dfcd44e'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_json(path):
    return json.loads(path.read_text())


def inputs():
    assert sha(PREVIOUS) == '8cfa7eba4c3fe33da32807a75950dcc358ce7baba4f5372108c3ff8b5f445cda'
    return {path: sha(ROOT / path) for path in (
        'docs/kling-studio-seam-finish/catalog.json',
        'artwork/kling-studio-jaw-fit/controls.json',
        'scripts/studio_jaw_fit.py', 'scripts/build-studio32-side.py',
        'scripts/kling_side_authoring.py',
        'artwork/kling-side-expansion/templates/male.registration.json',
        'docs/kling-side-workspace/assets/male.source.zip',
    )}


def shirts(source=PREVIOUS, previous='-v5', suffix='-v6'):
    tops = [item for group in read_json(source)['groups'] if group['character'] == 'male'
            for item in group['items'] if item['slot'] == 'top']
    assert len(tops) == len({item['id'] for item in tops}) == 16
    for item in tops:
        assert item['id'].endswith(previous)
        before = ASSETS / (item['id'] + '.zip')
        assert before == ROOT / item['url'].lstrip('/') and sha(before) == item['sha256']
        yield before, ASSETS / (item['id'].removesuffix(previous) + suffix + '.zip')


def catalog(rows, source=PREVIOUS):
    value = read_json(source)
    revisions = {row['previousId']: row for row in rows}
    fields = ('id', 'url', 'slot', 'sha256', 'bytes')
    for group in value['groups']:
        for item in group['items']:
            if item['id'] in revisions:
                item.update({key: revisions[item['id']][key] for key in fields})
        for preset in group['presets']:
            top = preset['selection']['top']
            if top in revisions:
                preset['selection']['top'] = revisions[top]['id']
    value['revisions'][:0] = [{'id': r['id'], 'previousId': r['previousId']} for r in rows]
    return value


def authoring():
    import studio_jaw_fit as fit
    spec = importlib.util.spec_from_file_location('jaw_base', ROOT / 'scripts/build-studio32-side.py')
    base = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(base)
    ctx = base.load_context('male', registration_path=REGISTRATION)
    fit.initialize(ctx, base.Bank(ASSETS / 'studio32-side-chalk-sailor-v5.zip'))
    assert sorted(fit.recipe['frameScope']) == list(POSES)
    return base, ctx, fit


def check_pixels(base, ctx, fit, before, after):
    """Re-decode both archives. Verify scope, anatomy and color independently of packing."""
    import numpy as np
    from scipy import ndimage as nd
    old, new = base.Bank(before), base.Bank(after)
    records = []
    for fid in FRAMES:
        bp, bo = old.frame(fid)
        patch, own = new.frame(fid)
        if fid not in POSES:
            assert np.array_equal(bp, patch) and np.array_equal(bo, own), (after.name, fid)
            continue
        expected, expected_own, scope, metrics = fit.repair(fid, bp, bo)
        assert np.array_equal(patch, expected) and np.array_equal(own, expected_own), (after.name, fid)
        released = bo & ~own
        edge = own & (bp[:, :, 3] != patch[:, :, 3])
        assert np.array_equal(scope, released | edge)
        assert metrics['releasedOwnership'] == int(released.sum())
        assert metrics['sourceAlphaMatchedEdgePixels'] == int(edge.sum())
        assert not (own & ~bo).any() and not patch[~own].any()
        assert np.array_equal(bp[:, :, :3][own], patch[:, :, :3][own])
        source = ctx.frames[fid]
        assert (patch[:, :, 3][edge] < bp[:, :, 3][edge]).all()
        assert np.array_equal(patch[:, :, 3][edge], source[:, :, 3][edge])
        protected = base.reviewed_protection(ctx, fid, old.manifest.get('handProtectionReviews', []))
        tank = ctx.masks(fid)['top']
        assert not (scope & (protected | tank | nd.binary_fill_holes(nd.binary_closing(tank, iterations=2)))).any()
        # Unowned coordinates are restored from the source by the compositor.
        changed = edge | (released & np.any(source != bp, axis=2))
        if scope.any():
            records.append({'frameId': fid, 'releasedPixels': int(released.sum()),
                            'detachedPixels': metrics['detachedRestoredPixels'],
                            'jawPixels': metrics['jawRestoredPixels'],
                            'edgeAlphaPixels': int(edge.sum()), 'changedPixels': int(changed.sum()),
                            'scopeSha256': base.sha(np.packbits(scope).tobytes())})
    assert records
    return records


def build():
    bindings = inputs()
    base, ctx, fit = authoring()
    rows = []
    with TemporaryDirectory() as tmp:
        for before, target in shirts():
            bank = base.Bank(before)
            manifest = bank.manifest
            frames, owners = {}, {}
            for fid in FRAMES:
                patch, own = bank.frame(fid)
                if fid in POSES:
                    patch, own, _, _ = fit.repair(fid, patch, own)
                frames[fid], owners[fid] = patch, own
            path = Path(tmp) / target.name
            base.pack_reviewed(ctx, manifest.get('handProtectionReviews', []), target.stem,
                               manifest['name'].replace('接缝修订', '领口修订'), 'top', frames, path,
                               manifest['provenance'] + ' V6 restores the native jaw contour and removes '
                               'detached cloth. See docs/kling-studio-jaw-fit/README.md.',
                               owners, painting_mode='patch')
            proof = check_pixels(base, ctx, fit, before, path)
            rows.append({'id': target.stem, 'previousId': before.stem, 'slot': 'top',
                         'url': '/' + str(target.relative_to(ROOT)), 'sha256': sha(path),
                         'bytes': path.stat().st_size, 'frames': proof})
            print(target.stem, len(proof), 'poses', flush=True)
        assert inputs() == bindings
        base.write_json(Path(tmp) / 'catalog.json', catalog(rows))
        base.write_json(Path(tmp) / 'release.json', {'inputsSha256': bindings, 'items': rows})
        publish(Path(tmp), OUT)


def publish(staging, out):
    out.mkdir(parents=True, exist_ok=True)
    additions = []
    for path in staging.iterdir():
        dest = (ASSETS if path.suffix == '.zip' else out) / path.name
        if dest.exists():
            assert sha(dest) == sha(path), f'Refusing to replace different published bytes: {dest}'
        else:
            additions.append((path, dest))
    for path, dest in additions:
        with dest.open('xb') as handle:
            handle.write(path.read_bytes())
    print('Registry SHA256', sha(out / 'release.json'))


def verify_jaw_release(current=None, pixels=False):
    assert sha(OUT / 'release.json') == REGISTRY_SHA
    release = read_json(OUT / 'release.json')
    assert inputs() == release['inputsSha256']
    assert read_json(OUT / 'catalog.json') == catalog(release['items'])
    tools = authoring() if pixels else None
    return verify_archives(current, release, shirts(), OUT, tools, check_pixels, POSES)


def verify_archives(current, release, pairs, out, tools, checker, poses=None):
    verified = []
    for (before, path), row in zip(pairs, release['items'], strict=True):
        assert row['id'] == path.stem and row['previousId'] == before.stem
        assert row['slot'] == 'top' and row['url'] == '/' + str(path.relative_to(ROOT))
        assert row['sha256'] == sha(path) and row['bytes'] == path.stat().st_size
        with zipfile.ZipFile(before) as old, zipfile.ZipFile(path) as new:
            prior = json.loads(old.read('manifest.json'))
            manifest = json.loads(new.read('manifest.json'))
        assert manifest['id'] == path.stem and prior['id'] == before.stem and manifest['slot'] == 'top'
        mutable = {'name', 'id', 'provenance', 'frames', 'pages'}
        assert {k: v for k, v in prior.items() if k not in mutable} == {
            k: v for k, v in manifest.items() if k not in mutable}
        assert [f['frameId'] for f in manifest['frames']] == list(FRAMES)
        ids = [f['frameId'] for f in row['frames']]
        assert ids and ids == sorted(set(ids)) and set(ids) <= set(FRAMES)
        if poses is not None:
            assert ids == list(poses)
        if tools:
            assert checker(*tools, before, path) == row['frames'], path
        item = {k: manifest[k] for k in ('id', 'slot', 'characterId', 'sourceSha256',
                                        'registrationSha256', 'frameWidth', 'frameHeight')}
        item.update(path=str(path.relative_to(ROOT)), sha256=row['sha256'], frameIds=list(FRAMES),
                    frameCount=len(FRAMES))
        if current is not None:
            for key, value in item.items():
                assert current[item['path']][key] == value, (item['path'], key)
        item['review'] = str((out / 'README.md').relative_to(ROOT))
        verified.append(item)
    return verified


def verify_receipts():
    """Match browser downloads to production renders in the same native pose order."""
    runtime = read_json(OUT / 'verification.json')
    browser = read_json(OUT / 'browser.json')
    assert runtime['releaseSha256'] == browser['releaseSha256'] == REGISTRY_SHA
    assert runtime['revisedFrameIds'] == browser['frameIds'] == list(POSES)
    assert not browser['errors'] and browser['sourceJump']
    assert browser['matchedOriginalLinks'] == len(browser['results']) == len(runtime['records']) == 16
    downloads = {r['id']: r for r in browser['results']}
    counts = {r['id']: sum(f['changedPixels'] for f in r['frames'])
              for r in read_json(OUT / 'release.json')['items']}
    tops = {p['id']: p['selection']['top'] for g in read_json(OUT / 'catalog.json')['groups']
            if g['character'] == 'male' for p in g['presets']}
    for record in runtime['records']:
        pngs = downloads.pop(record['id'])
        assert record['changedPixels'] == counts.pop(tops[record['id']])
        assert record['changedFrames'] == pngs['matchedPngs'] == len(POSES)
        assert record['unchangedFrames'] == len(FRAMES) - len(POSES)
        assert record['revisedPngsSha256'] == pngs['concatenatedPngSha256']
    assert not downloads and not counts


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--build', action='store_true')
    parser.add_argument('--pixels', action='store_true')
    parser.add_argument('--receipts', action='store_true')
    args = parser.parse_args()
    if args.build:
        build()
    if not args.build or args.pixels or args.receipts:
        items = verify_jaw_release(pixels=args.pixels)
        if args.receipts:
            verify_receipts()
        print(json.dumps({'passed': True, 'archives': len(items), 'nativeFrames': len(FRAMES) * len(items),
                          'browserReceiptsChecked': args.receipts,
                          'pixelScopeChecked': args.pixels, 'revisedPosePairs': len(POSES) * len(items)}))
