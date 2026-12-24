#!/usr/bin/env python3
"""Compose reviewed cloth-fitting fixes as additive V5 banks, never replace V4."""
import argparse
import importlib.util
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]


def module(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / filename)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


b = module('seam_base', 'build-studio32-side.py')
OUT = ROOT / 'docs/kling-studio-seam-finish'
TEMP = ROOT / '.review-tmp/kling-studio-seam-finish-authoring'
KEYS = [58, 61, 64, 65, 67, 69, 71, 73, 75, 78, 81, 84, 87, 89, 90, 91]


def runs(mask):
    rows = []
    for y in np.where(mask.any(axis=1))[0]:
        xs = np.where(mask[y])[0]
        for group in np.split(xs, np.where(np.diff(xs) > 1)[0] + 1):
            rows.append([int(y), int(group[0]), int(group[-1])])
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--group', choices=['day', 'evening'])
    parser.add_argument('--items', nargs='*')
    parser.add_argument('--package', action='store_true')
    args = parser.parse_args()
    sleeve = module('seam_sleeves', 'studio_seam_sleeves.py')
    collar = module('seam_collar', 'studio_seam_collar.py')
    ctx = b.load_context('male', registration_path=ROOT / 'artwork/kling-side-expansion/templates/male.registration.json')
    reference = b.Bank(ROOT / 'docs/kling-studio-side/assets/male/studio32-side-chalk-sailor-v4.zip')
    sleeve.initialize(ctx, reference)
    collar.initialize(ctx, reference)
    definitions = [r for r in b.definitions('male') if (not args.group or r['group'] == 'male-' + args.group)
                   and (not args.items or r['id'] in args.items)]
    assert definitions
    scopes = {}
    for row in definitions:
        gid = row['id'].replace('studio32-', 'studio32-side-')[:-2] + 'v5'
        previous = gid[:-2] + 'v4'
        bank = b.Bank(ROOT / f'docs/kling-studio-side/assets/male/{previous}.zip')
        donor = (b.male_day if row['group'] == 'male-day' else b.male_evening).FabricDonor(row['definitionPath'])
        inputs = [Path(__file__), ROOT / 'scripts/studio_seam_sleeves.py', ROOT / 'scripts/studio_seam_collar.py',
                  *sorted((ROOT / 'artwork/kling-studio-seam-finish').glob('*.json')),
                  ROOT / 'scripts/build-studio32-side.py', ROOT / 'scripts/kling_side_authoring.py',
                  ROOT / 'scripts/studio32-male-day-build.py', ROOT / 'scripts/studio32-male-evening-build.py',
                  ROOT / 'scripts/prepare-kling-warm-date-male.py', bank.path, reference.path,
                  row['definitionPath'], donor.path, ROOT / 'docs/kling-side-workspace/assets/male.source.zip',
                  ROOT / 'artwork/kling-side-expansion/templates/male.registration.json']
        input_hashes = {str(p.relative_to(ROOT)): b.sha(p.read_bytes()) for p in inputs}
        folder = (OUT / 'release' if args.package else TEMP) / gid
        folder.mkdir(parents=True, exist_ok=True)
        frames, owners, records, unchanged, pairs = {}, {}, [], [], []
        for fid in (range(107) if args.package else KEYS):
            patch, own = bank.frame(fid)
            source = ctx.frames[fid]
            sleeve_patch, sleeve_own, sleeve_scope, sleeve_metrics = sleeve.repair(row, donor, fid, patch, own)
            out, ownership, collar_scope, collar_metrics = collar.repair(row, donor, fid, sleeve_patch, sleeve_own)
            assert np.array_equal(ownership, sleeve_own) and np.array_equal(out[:, :, 3], sleeve_patch[:, :, 3]), 'Collar must preserve alpha/ownership'
            assert not (sleeve_scope & collar_scope).any(), 'Sleeve and collar repair domains overlap'
            scope = sleeve_scope | collar_scope
            protected = b.reviewed_protection(ctx, fid, bank.manifest.get('handProtectionReviews', []))
            before = source.copy(); before[own] = patch[own]
            after = source.copy(); after[ownership] = out[ownership]
            changed = np.any(after != before, axis=2)
            raw_changed = np.any(out != patch, axis=2) | (ownership != own)
            assert not (raw_changed & ~scope).any(), (gid, fid, 'raw pixels outside scope')
            assert not (changed & protected).any(), (gid, fid, 'protected source changed')
            assert np.array_equal(out[protected], patch[protected]) and np.array_equal(ownership[protected], own[protected])
            assert not (own & ~ownership & ctx.masks(fid)['top']).any(), (gid, fid, 'original tank exposed')
            assert not out[~ownership].any(), (gid, fid, 'unowned patch data')
            frames[fid], owners[fid] = out, ownership
            if raw_changed.any():
                scopes[fid] = scopes.get(fid, np.zeros_like(scope)) | scope
                records.append({'frameId': fid, 'changedPixels': int(changed.sum()),
                                'changedPatchPixels': int(np.any(out != patch, axis=2).sum()),
                                'addedOwnership': int((ownership & ~own).sum()),
                                'releasedOwnership': int((own & ~ownership).sum()),
                                'protectedChangedPixels': 0, 'repairRuns': runs(scope),
                                'sleeveRepairRuns': runs(sleeve_scope), 'collarRepairRuns': runs(collar_scope),
                                'sleeve': sleeve_metrics, 'collar': collar_metrics,
                                'patchSha256': b.sha(out.tobytes()), 'ownershipSha256': b.sha(ownership.tobytes())})
            else:
                unchanged.append(fid)
            if fid in KEYS:
                pairs.append((fid, before, after))
        for start in range(0, len(pairs), 4):
            chunk = pairs[start:start + 4]
            board = Image.new('RGB', (880, len(chunk) * 330), '#eee8dd')
            draw = ImageDraw.Draw(board)
            for i, (fid, before, after) in enumerate(chunk):
                neck = b.point(ctx.registered[fid]['points'], 'neck')
                box = (round(neck[0]) - 115, round(neck[1]) - 45, round(neck[0]) + 105, round(neck[1]) + 110)
                for column, (label, rgba) in enumerate([('V4', before), ('V5', after)]):
                    image = Image.fromarray(rgba).crop(box).resize((440, 310), Image.Resampling.NEAREST)
                    board.paste(image, (440 * column, i * 330 + 20), image)
                    draw.text((440 * column + 5, i * 330 + 4), f'{label} / {gid} / {fid}', fill='black')
            board.save(folder / f'comparison-{start}.png')
        report = {'id': gid, 'previousId': previous, 'character': 'male', 'group': 'studio-' + row['group'].split('-')[1],
                  'slot': 'top', 'baseline': {'file': str(bank.path.relative_to(ROOT)), 'sha256': b.sha(bank.path.read_bytes())},
                  'frames': records, 'unchangedFrames': unchanged, 'inputsSha256': input_hashes}
        if args.package:
            assert records, 'No repair to publish'
            target = ROOT / f'docs/kling-studio-side/assets/male/{gid}.zip'
            assert not target.exists(), target
            result = b.pack_reviewed(ctx, bank.manifest.get('handProtectionReviews', []), gid,
                                     bank.manifest['name'].replace('姿势修订', '接缝修订'), 'top', frames, target,
                                     bank.manifest['provenance'] + ' V5 local far-sleeve fitting; reviewed collar pixels preserved. '
                                     'Existing traced cloth, source anatomy, registration, head/hand protection and motion stay fixed. '
                                     'See docs/kling-studio-seam-finish/README.md.', owners, painting_mode='patch')
            report.update(url='/' + str(target.relative_to(ROOT)), sha256=result['sha256'], bytes=result['bytes'])
        for path, digest in input_hashes.items():
            assert b.sha((ROOT / path).read_bytes()) == digest, f'Authoring input changed during generation: {path}'
        b.write_json(folder / 'audit.json', report)
        print(json.dumps({'id': gid, 'changedFrames': len(records), 'changedPixels': sum(r['changedPixels'] for r in records)}), flush=True)
    if args.package:
        scope_path = OUT / f'scope-{args.group or "all"}.json'
        b.write_json(scope_path, {'sourceSha256': ctx.source_sha256, 'registrationSha256': ctx.registration_sha256,
                                 'frames': [{'frameId': fid, 'repairRuns': runs(scope)} for fid, scope in sorted(scopes.items())]})


if __name__ == '__main__':
    main()
