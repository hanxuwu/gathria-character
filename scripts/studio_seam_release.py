"""Verify additive V5 repair scope against immutable V4 artwork and source."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / 'docs/kling-studio-seam-finish'
BASELINE = ROOT / 'artwork/kling-studio-seam-finish/baseline.json'
BASELINE_SHA = '39ed6ebeacafa1125a679438ecc9bfa70b1b2cdd90dfd4af3236c7970044e1e9'
REGISTRY_SHA = 'afd7fd9b8633466eeceaf3fa9dd6c2c8c0b42b576dd31b82ea9c628cea4539d8'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def catalog(rows):
    value = json.loads((ROOT / 'docs/kling-studio-pose-fit/catalog.json').read_text())
    by_old = {row['previousId']: row for row in rows}
    for group in value['groups']:
        for item in group['items']:
            if item['id'] in by_old:
                item.update({key: by_old[item['id']][key] for key in ['id', 'url', 'slot', 'sha256', 'bytes']})
        for preset in group['presets']:
            if preset['selection']['top'] in by_old:
                preset['selection']['top'] = by_old[preset['selection']['top']]['id']
    value['revisions'] = [{'id': r['id'], 'previousId': r['previousId']} for r in rows] + value['revisions']
    return value


def preserved(current=None):
    assert sha(BASELINE) == BASELINE_SHA, 'Preserved V4 snapshot changed'
    baseline = json.loads(BASELINE.read_text())
    assert len(baseline['assets']) == 284
    assert len({r['path'] for r in baseline['assets']}) == 284
    for row in baseline['assets']:
        assert sha(ROOT / row['path']) == row['sha256'], row['path']
        if current is not None:
            assert current[row['path']]['id'] == row['id'] and current[row['path']]['sha256'] == row['sha256']
    for row in baseline['immutableFiles']:
        assert sha(ROOT / row['path']) == row['sha256'], row['path']
    return baseline


def decode_runs(rows, np):
    mask = np.zeros((768, 512), bool)
    for row in rows:
        assert len(row) == 3 and all(type(n) is int for n in row)
        y, x0, x1 = row
        assert 0 <= y < 768 and 0 <= x0 <= x1 < 512
        assert not mask[y, x0:x1 + 1].any(), 'Overlapping scope runs'
        mask[y, x0:x1 + 1] = True
    return mask


def verify_seam_release(current=None, pixels=False):
    preserved(current)
    assert sha(FOLDER / 'release.json') == REGISTRY_SHA
    release = json.loads((FOLDER / 'release.json').read_text())
    assert release['preservedBaselineSha256'] == BASELINE_SHA
    rows = release['items']
    assert len(rows) == 16 and len({r['id'] for r in rows}) == 16
    previous_catalog = json.loads((ROOT / 'docs/kling-studio-pose-fit/catalog.json').read_text())
    expected = {item['id']: group['collection'] for group in previous_catalog['groups']
                if group['character'] == 'male' for item in group['items'] if item['slot'] == 'top'}
    assert len(expected) == 16 and {r['previousId'] for r in rows} == set(expected)
    for row in rows:
        assert row['id'] == row['previousId'].removesuffix('-v4') + '-v5'
        assert row['character'] == 'male' and row['slot'] == 'top' and row['group'] == expected[row['previousId']]
    assert sha(ROOT / 'docs/kling-studio-pose-fit/catalog.json') == release['previousCatalogSha256']
    assert sha(FOLDER / 'scope.json') == release['scopeSha256']
    assert json.loads((FOLDER / 'catalog.json').read_text()) == catalog(rows)
    scope = json.loads((FOLDER / 'scope.json').read_text())
    declared = {r['frameId']: r for r in scope['frames']}
    assert len(declared) == len(scope['frames']) and set(declared) <= set(range(65, 91))
    if pixels:
        import numpy as np
        spec = importlib.util.spec_from_file_location('seam_verify_base', ROOT / 'scripts/build-studio32-side.py')
        b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
        ctx = b.load_context('male', registration_path=ROOT / 'artwork/kling-side-expansion/templates/male.registration.json')
        assert ctx.source_sha256 == scope['sourceSha256'] and ctx.registration_sha256 == scope['registrationSha256']
    results = []
    for row in rows:
        path, prior = ROOT / row['url'].lstrip('/'), ROOT / row['baseline']['file']
        assert sha(path) == row['sha256'] and sha(prior) == row['baseline']['sha256']
        assert sha(ROOT / row['audit']['file']) == row['audit']['sha256']
        proof = json.loads((ROOT / row['audit']['file']).read_text())
        for filename, digest in proof['inputsSha256'].items():
            assert sha(ROOT / filename) == digest, filename
        assert proof['id'] == row['id'] and proof['previousId'] == row['previousId']
        assert proof['baseline'] == row['baseline']
        with zipfile.ZipFile(path) as z, zipfile.ZipFile(prior) as old:
            manifest = json.loads(z.read('manifest.json')); previous = json.loads(old.read('manifest.json'))
        assert manifest['id'] == row['id'] and previous['id'] == row['previousId']
        assert manifest['slot'] == previous['slot'] == row['slot']
        mutable = {'id', 'name', 'provenance', 'pages', 'frames'}
        assert {k: v for k, v in manifest.items() if k not in mutable} == {k: v for k, v in previous.items() if k not in mutable}
        assert [f['frameId'] for f in manifest['frames']] == [f['frameId'] for f in previous['frames']] == list(range(107))
        records = {r['frameId']: r for r in proof['frames']}
        assert len(records) == len(proof['frames']) and set(records) <= set(declared)
        assert sorted([*records, *proof['unchangedFrames']]) == list(range(107))
        if pixels:
            bank, baseline = b.Bank(path), b.Bank(prior)
            for fid in range(107):
                patch, own = bank.frame(fid); bp, bo = baseline.frame(fid)
                if fid not in records:
                    assert np.array_equal(patch, bp) and np.array_equal(own, bo), (row['id'], fid, 'unlisted pose')
                    continue
                record = records[fid]
                allowed = decode_runs(record['repairRuns'], np)
                sleeve = decode_runs(record['sleeveRepairRuns'], np)
                collar = decode_runs(record['collarRepairRuns'], np)
                assert np.array_equal(allowed, sleeve | collar) and not (sleeve & collar).any()
                assert not (allowed & ~decode_runs(declared[fid]['repairRuns'], np)).any()
                assert np.array_equal(patch[~allowed], bp[~allowed]) and np.array_equal(own[~allowed], bo[~allowed]), (row['id'], fid, 'raw out-of-scope edit')
                assert np.array_equal(patch[:, :, 3][collar], bp[:, :, 3][collar]) and np.array_equal(own[collar], bo[collar]), 'Collar alpha/ownership changed'
                assert not (collar & ~ctx.masks(fid)['top']).any(), 'Collar outside source cloth'
                assert not (own & ~bo).any(), 'V5 must not invent new clothing coverage'
                assert not (bo & ~own & ctx.masks(fid)['top']).any(), 'Original tank exposed'
                assert not patch[~own].any(), 'Unowned patch data'
                before = ctx.frames[fid].copy(); before[bo] = bp[bo]
                after = ctx.frames[fid].copy(); after[own] = patch[own]
                changed = np.any(after != before, axis=2)
                protected = b.reviewed_protection(ctx, fid, manifest.get('handProtectionReviews', []))
                assert not (changed & protected).any()
                assert np.array_equal(patch[protected], bp[protected]) and np.array_equal(own[protected], bo[protected])
                assert np.array_equal(after[bo & ~own], ctx.frames[fid][bo & ~own]), 'Released cuff does not restore original source'
                assert b.sha(patch.tobytes()) == record['patchSha256'] and b.sha(own.tobytes()) == record['ownershipSha256']
                assert int(changed.sum()) == record['changedPixels']
                assert int(np.any(patch != bp, axis=2).sum()) == record['changedPatchPixels']
                assert int((bo & ~own).sum()) == record['releasedOwnership'] and record['addedOwnership'] == 0
        item = {k: manifest[k] for k in ['id', 'slot', 'characterId', 'sourceSha256', 'registrationSha256', 'frameWidth', 'frameHeight']}
        item.update(path=str(path.relative_to(ROOT)), sha256=row['sha256'], frameIds=list(range(107)), frameCount=107,
                    review='docs/kling-studio-seam-finish/README.md')
        if current is not None:
            for key, value in item.items():
                if key != 'review':
                    assert current[item['path']][key] == value
        results.append(item)
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--pixels', action='store_true'); args = parser.parse_args()
    rows = verify_seam_release(pixels=args.pixels)
    proofs = [json.loads((ROOT / row['audit']['file']).read_text()) for row in json.loads((FOLDER / 'release.json').read_text())['items']]
    print(json.dumps({'passed': True, 'archives': len(rows), 'nativeFrames': 107 * len(rows), 'preservedPreviousArchives': 284,
                      'pixelScopeChecked': args.pixels, 'revisedPosePairs': sum(len(p['frames']) for p in proofs),
                      'unchangedPosePairs': sum(len(p['unchangedFrames']) for p in proofs)}))
