"""Cross-check the production exports against the raw garment deltas and make native QA sheets."""
import hashlib
import json

from PIL import Image, ImageDraw, ImageFont

from studio_jaw_release import FRAMES, OUT, POSES, REGISTRATION, ROOT, read_json, sha, verify_jaw_release

WORK = ROOT / '.review-tmp/kling-studio-jaw-fit'
SAMPLES = ('studio32-chalk-sailor', 'studio32-celestial-chart')


def sheets(name, frames, ctx):
    """Each row uses a single native crop for all three columns, displayed at integer 2x."""
    from kling_side_authoring import load_context
    ctx = ctx or load_context('male', registration_path=REGISTRATION)
    font = ImageFont.load_default(size=16)
    for start in (0, 6):
        sheet = Image.new('RGB', (1088, 52 + 6 * 218), '#f4efe5')
        draw = ImageDraw.Draw(sheet)
        draw.rectangle((0, 0, sheet.width, 51), fill='#192b40')
        for x, title in [(16, 'Frame'), (92, 'Kling source'), (424, 'V5'), (756, 'V6')]:
            draw.text((x, 16), title, font=font, fill='white')
        for index, fid in enumerate(POSES[start:start+6]):
            y = 52 + index * 218
            draw.text((22, y + 94), str(fid), font=font, fill='#192b40')
            neck = ctx.registered[fid]['points']['neck']
            x0, y0 = round(neck['x']) - 36, round(neck['y']) - 38
            box = (x0, y0, x0 + 162, y0 + 106)
            bounds = frames[fid]['changedBounds']
            for axis, size, lo, hi in [('x', 'width', x0, box[2]), ('y', 'height', y0, box[3])]:
                assert lo <= bounds[axis] and bounds[axis] + bounds[size] <= hi, (name, fid, bounds, box)
            for j, directory in enumerate([None, 'before-frames', 'frames']):
                if directory is None:
                    image = Image.fromarray(ctx.frames[fid])
                else:
                    path = WORK / name / directory / f'{fid}.png'
                    assert sha(path) == frames[fid]['beforePngSha256' if j == 1 else 'pngSha256']
                    image = Image.open(path).convert('RGBA')
                crop = image.crop(box).resize((324, 212), Image.Resampling.NEAREST)
                sheet.paste(crop, (88 + j * 332, y + 3), crop)
            draw.line([(0, y + 217), (sheet.width, y + 217)], fill='#c4c2bc')
        sheet.save(OUT / f'{name}-{start // 6 + 1}.png')
    return ctx


def main():
    verify_jaw_release()
    summary = read_json(WORK / 'summary-all.json')
    assert summary['cases'] == 16 and summary['allTechnicalChecksPassed']
    for path, digest in summary['codeSha256'].items():
        assert sha(ROOT / path) == digest, path
    release = {r['id']: r for r in read_json(OUT / 'release.json')['items']}
    records, ctx = [], None
    decoded = sorted({i + offset for i in POSES for offset in (-1, 0, 1)})
    for item in summary['reports']:
        name = item['id']
        path = WORK / name / 'report.json'
        assert sha(path) == item['reportSha256']
        report = read_json(path)
        assert report['codeSha256'] == summary['codeSha256'] and report['id'] == name
        assert report['changedFrameIds'] == list(POSES)
        shirt = release.pop(item['afterGarment']['id'])
        assert shirt['sha256'] == item['afterGarment']['sha256']
        counts = {f['frameId']: f['changedPixels'] for f in shirt['frames']}
        frames = report['frameHashes']
        assert [f['frameId'] for f in frames] == list(FRAMES)
        for f in frames:
            assert f['changedPixels'] == counts.get(f['frameId'], 0)
            assert (f['beforeRgbaSha256'] == f['rgbaSha256']) == (f['frameId'] not in POSES)
        trip = report['roundTrip']
        assert trip['pngDecodedRgbaExact'] and trip['pngDecodedFrameIds'] == decoded
        for key in ('savedProjectAllFramesPixelExact', 'sourceRegistrationAndEmbeddedGarmentsByteExact',
                    'deterministicResaveExact', 'independentPackAllFramesPixelExact',
                    'independentGameplayAndGeometryExact', 'independentFacingAndSourceIdentityExact'):
            assert trip[key] is True
        record = {k: item[k] for k in ('id', 'changedFrames', 'unchangedFrames', 'changedPixels',
                                       'beforeAggregateSha256', 'afterAggregateSha256', 'renderedFrameHashesSha256')}
        digest = hashlib.sha256()
        for fid in POSES:
            digest.update((WORK / name / 'frames' / f'{fid}.png').read_bytes())
        record['revisedPngsSha256'] = digest.hexdigest()
        for kind in ('editableProject', 'characterPack'):
            path = ROOT / trip[kind]['file']
            assert sha(path) == trip[kind]['sha256']
            record[kind + 'Sha256'] = trip[kind]['sha256']
        records.append(record)
        if name in SAMPLES:
            ctx = sheets(name, frames, ctx)
    assert not release
    proof = {'releaseSha256': sha(OUT / 'release.json'), 'verifierSha256': sha(ROOT / summary['producer']),
             'nativeFrames': len(records) * len(FRAMES), 'revisedFrameIds': list(POSES),
             'pngDecodedFrameIds': decoded,
             'checks': 'All native RGBA frames compared before and after, after project reopen and in the decoded standalone atlas. Embedded archives and deterministic resave matched.',
             'records': records}
    (OUT / 'verification.json').write_text(json.dumps(proof, indent=2) + '\n')
    print(f"Verified {len(records)} outfits and {proof['nativeFrames']} native frames.")


if __name__ == '__main__':
    main()
