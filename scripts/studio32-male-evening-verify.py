#!/usr/bin/env python3
"""Decode every new archive and bind it to the approved Studio32 prototypes.

This checks assets only. Runtime/GIF/export acceptance is reported by the
collection integration separately; it is not inferred from these assertions.
"""
from pathlib import Path
import argparse, hashlib, io, json, zipfile
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs/kling-studio-32/male-evening'
TEMP = Path('/tmp/studio32-male-evening/prepared')
BASE = ROOT / 'docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip'
KEYS = (0, 51, 55, 59, 60, 78, 79, 86, 95, 96, 104, 105, 109, 110)

def sha(value):
    return hashlib.sha256(value).hexdigest()

def read_bank(path):
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        files = {name: archive.read(name) for name in archive.namelist()}
    manifest = json.loads(files['manifest.json'])
    pages = [np.asarray(Image.open(io.BytesIO(files[p['file']])).convert('RGBA')) for p in manifest['pages']]
    return files, manifest, pages

def native(frame, pages):
    rect, offset = frame['rect'], frame['offset']
    result = np.zeros((1056, 704, 4), np.uint8)
    result[offset['y']:offset['y'] + rect['height'], offset['x']:offset['x'] + rect['width']] = pages[frame['page']][rect['y']:rect['y'] + rect['height'], rect['x']:rect['x'] + rect['width']]
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--approved-a', required=True)
    parser.add_argument('--approved-b', required=True)
    parser.add_argument('--full-a', required=True)
    parser.add_argument('--full-b', required=True)
    args = parser.parse_args()
    release_path = DOCS / 'release.json'
    release = json.loads(release_path.read_text())
    assert release['group'] == 'male-evening' and len(release['items']) == 8
    base_files, base_manifest, base_pages = read_bank(BASE)
    evidence = []
    for item in release['items']:
        gid = item['id']
        board = 'a' if item['donor']['file'].endswith('board-a.png') else 'b'
        approved_run = getattr(args, 'approved_' + board)
        full_run = getattr(args, 'full_' + board)
        approved_dir, full_dir = TEMP / approved_run / gid, TEMP / full_run / gid
        approved = json.loads((approved_dir / 'audit.json').read_text())
        full = json.loads((full_dir / 'audit.json').read_text())
        assert full == item
        for key in ['id', 'sourceTemplate', 'baseSha256', 'sourceSha256', 'registrationSha256', 'preset', 'donor', 'donorDefinitions', 'authoring']:
            assert approved[key] == item[key], (gid, key)
        for binding in [item['donor'], item['donorDefinitions']]:
            assert sha((ROOT / binding['file']).read_bytes()) == binding['sha256']
        assert sha((ROOT / item['authoring']['driverFile']).read_bytes()) == item['authoring']['driverSha256']
        for path, digest in item['authoring']['helperSha256'].items():
            assert sha((ROOT / path).read_bytes()) == digest
        path = ROOT / item['file']
        assert sha(path.read_bytes()) == item['sha256'] and path.stat().st_size == item['bytes']
        files, manifest, pages = read_bank(path)
        assert set(files) == set(base_files)
        assert {k: v for k, v in manifest.items() if k not in ('id', 'name', 'provenance')} == {k: v for k, v in base_manifest.items() if k not in ('id', 'name', 'provenance')}
        allowed = {'manifest.json'} | {p['file'] for p in manifest['pages']}
        assert all(files[name] == base_files[name] for name in files if name not in allowed)
        for page, before, after in zip(manifest['pages'], base_pages, pages):
            mask = np.asarray(Image.open(io.BytesIO(files[page['maskFile']])).convert('RGBA'))[:, :, 3] > 0
            assert np.array_equal(before[:, :, 3], after[:, :, 3])
            assert np.array_equal(before[~mask], after[~mask])
        audits = {frame['frameId']: frame for frame in item['frames']}
        assert len(manifest['frames']) == len(audits) == item['nativeFrames'] == 88
        for frame in manifest['frames']:
            assert sha(native(frame, pages).tobytes()) == audits[frame['frameId']]['rgbaSha256'], (gid, frame['frameId'])
        png_checks = []
        assert len(approved['frames']) == len(KEYS)
        for frame in approved['frames']:
            assert frame == audits[frame['frameId']]
        for fid in KEYS:
            before = (approved_dir / f'native-{fid}.png').read_bytes()
            after = (full_dir / f'native-{fid}.png').read_bytes()
            assert before == after, (gid, fid)
            png_checks.append({'frameId': fid, 'approvedPngSha256': sha(before), 'fullPngSha256': sha(after), 'byteExact': True})
        evidence.append({'id': gid, 'archiveSha256': item['sha256'], 'decodedFrames': 88, 'approvedRun': approved_run, 'fullRun': full_run, 'approvedAuditSha256': sha((approved_dir / 'audit.json').read_bytes()), 'archiveMetadataExact': True, 'atlasAlphaExact': True, 'atlasOutsideOwnershipExact': True, 'ownershipMaskFilesExact': True, 'approvedNativePngs': png_checks})
    result = {'version': 1, 'group': 'male-evening', 'releaseSha256': sha(release_path.read_bytes()), 'baselineSha256': sha(BASE.read_bytes()), 'archiveCount': 8, 'decodedNativeFrames': sum(e['decodedFrames'] for e in evidence), 'approvedNativePngPairs': sum(len(e['approvedNativePngs']) for e in evidence), 'items': evidence, 'scope': 'Asset/binding verification only; does not claim all poses or production composites are visually flawless.'}
    target = DOCS / 'prototype-to-full-proof.json'
    target.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps({'file': str(target.relative_to(ROOT)), 'sha256': sha(target.read_bytes()), 'releaseSha256': result['releaseSha256'], 'archives': 8, 'decodedFrames': 704, 'approvedNativePngPairs': result['approvedNativePngPairs']}, indent=2))

if __name__ == '__main__':
    main()
