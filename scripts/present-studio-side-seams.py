#!/usr/bin/env python3
"""Faithful review layouts from hash-checked V4/V5 production frame exports."""
import argparse
import hashlib
import json
from functools import lru_cache
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / 'docs/kling-studio-seam-finish/review'
ACCEPTANCE = ROOT / 'docs/kling-studio-seam-finish/acceptance'
REPRESENTATIVES = ['studio32-chalk-sailor', 'studio32-cocoa-leather', 'studio32-celestial-chart']
KEYS = [64, 65, 67, 69, 71, 73, 75, 78, 81, 84, 87, 89, 90, 91]
REGISTRATION = ROOT / 'artwork/kling-side-expansion/templates/male.registration.json'
REG = {frame['frameId']: frame for frame in json.loads(REGISTRATION.read_text())['frames']}
BG = '#eee8dd'
TEXT = '#302b25'


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def local(path):
    return ROOT / path.lstrip('/')


@lru_cache(maxsize=16)
def proof(look):
    path = ACCEPTANCE / look / 'report.json'
    report = json.loads(path.read_text())
    assert report['id'] == look and report['nativeFrames'] == 107
    assert report['visualAcceptance'] == 'separate-manual-review'
    for filename, expected in {**report['codeSha256'], **report['inputsSha256']}.items():
        assert sha(local(filename)) == expected, f'Stale runtime proof input: {filename}'
    comparison = report['comparison']
    assert comparison['anchorAndManifestExact']
    assert len(comparison['beforeFrameHashes']) == len(report['frameHashes']) == 107
    assert comparison['registrationSha256'] == sha(REGISTRATION)
    assert report['actions']['jump']['fps'] == 24
    assert report['actions']['jump']['loop'] is False
    assert report['roundTrip']['savedProjectAllFramesPixelExact']
    assert report['roundTrip']['independentPackAllFramesPixelExact']
    assert report['roundTrip']['independentGameplayMetadataExact']
    assert report['roundTrip']['anchorExact']
    return report


@lru_cache(maxsize=48)
def native(look, edition, fid):
    report = proof(look)
    before = edition == 'before'
    directory = report['comparison']['beforeFrameDirectory' if before else 'afterFrameDirectory']
    hashes = report['comparison']['beforeFrameHashes'] if before else report['frameHashes']
    entry = next(frame for frame in hashes if frame['frameId'] == fid)
    path = local(directory) / f'{fid}.png'
    assert sha(path) == entry['pngSha256'], f'Frame differs from runtime proof: {path}'
    with Image.open(path) as image:
        result = image.convert('RGBA')
    assert result.size == (entry['width'], entry['height'])
    assert hashlib.sha256(result.tobytes()).hexdigest() == entry['rgbaSha256']
    return result


def detail(look, edition, fid, facing='right'):
    neck = REG[fid]['points']['neck']
    box = (round(neck['x']) - 115, round(neck['y']) - 35,
           round(neck['x']) + 105, round(neck['y']) + 120)
    image = native(look, edition, fid).crop(box)
    if facing == 'left':
        image = ImageOps.mirror(image)
    return image.resize((440, 310), Image.Resampling.NEAREST)


def save_png(output, name, board, records, **metadata):
    path = output / name
    board.save(path)
    with Image.open(path) as check:
        check.load()
        assert check.size == board.size and check.mode == 'RGB'
    records.append({'file': str(path.relative_to(ROOT)), 'sha256': sha(path),
                    'width': board.width, 'height': board.height, **metadata})


def save_gif(output, name, frames, loop, records, **metadata):
    # Both editions share one palette and identical background/crop/tick. GIF
    # centiseconds approximate 24fps without changing native IDs or action order.
    samples = Image.new('RGB', (256, 128 * len(frames)), BG)
    for index, frame in enumerate(frames):
        thumbnail = frame.copy()
        thumbnail.thumbnail((256, 128))
        samples.paste(thumbnail, (0, index * 128))
    palette = samples.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
    durations = [round((index + 1) * 100 / 24) * 10 - round(index * 100 / 24) * 10
                 for index in range(len(frames))]
    path = output / name
    indexed[0].save(path, save_all=True, append_images=indexed[1:], duration=durations,
                    optimize=False, disposal=2, **({'loop': 0} if loop else {}))
    with Image.open(path) as gif:
        assert gif.n_frames == len(frames)
        assert ('loop' in gif.info) == loop
        if loop:
            assert gif.info['loop'] == 0
        actual = []
        for index in range(gif.n_frames):
            gif.seek(index)
            actual.append(gif.info['duration'])
            gif.load()
        assert actual == durations
    records.append({'file': str(path.relative_to(ROOT)), 'sha256': sha(path),
                    'frames': len(frames), 'durationMs': sum(durations),
                    'durationsMs': durations, 'loop': loop, 'nativeFps': 24, **metadata})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    output = args.output.resolve()
    output.relative_to(ROOT)
    # Do not create a partial review from missing proofs or authored prototypes.
    looks = sorted(path.parent.name for path in ACCEPTANCE.glob('*/report.json'))
    assert len(looks) == 16, 'Wait for all sixteen runtime acceptance reports.'
    reference = proof(REPRESENTATIVES[0])
    for look in looks:
        report = proof(look)
        assert report['actions'] == reference['actions']
        assert report['sourceActions'] == reference['sourceActions']
        assert report['runJumpSequence'] == reference['runJumpSequence']
        assert report['anchor'] == reference['anchor']
        assert report['comparison']['sourceSha256'] == reference['comparison']['sourceSha256']
    output.mkdir(parents=True, exist_ok=True)
    records = []

    for look in REPRESENTATIVES:
        board = Image.new('RGB', (880, 340 * len(KEYS)), BG)
        draw = ImageDraw.Draw(board)
        for row, fid in enumerate(KEYS):
            for col, edition in enumerate(['before', 'after']):
                image = detail(look, edition, fid)
                board.paste(image, (col * 440, row * 340 + 30), image)
                draw.text((col * 440 + 5, row * 340 + 4),
                          f'{"V4" if edition == "before" else "V5"} / {look[9:]} / native frame {fid}', fill=TEXT)
                if fid in [64, 65, 90, 91]:
                    draw.text((col * 440 + 5, row * 340 + 16), 'Sleeve scope boundary: retain native adjacent poses', fill=TEXT)
        save_png(output, f'{look}-native-keyframes.png', board, records,
                 looks=[look], nativeFrameIds=KEYS, scale=2, crop='native-neck-relative')

    # All designs are visible at two difficult poses; filenames identify the
    # exact native frame rather than suggesting exhaustive visual acceptance.
    for fid in [67, 81]:
        board = Image.new('RGB', (880, 330 * len(looks)), BG)
        draw = ImageDraw.Draw(board)
        for row, look in enumerate(looks):
            for col, edition in enumerate(['before', 'after']):
                image = detail(look, edition, fid)
                board.paste(image, (col * 440, row * 330 + 20), image)
                draw.text((col * 440 + 5, row * 330 + 4),
                          f'{"V4" if edition == "before" else "V5"} / {look[9:]} / native frame {fid}', fill=TEXT)
        save_png(output, f'all-sixteen-native-{fid}.png', board, records,
                 looks=looks, nativeFrameIds=[fid], scale=2, crop='native-neck-relative')

    jump = reference['actions']['jump']['frames']
    assert all(fid in REG for fid in jump)
    for facing in ['right', 'left']:
        frames = []
        for tick, fid in enumerate(jump):
            board = Image.new('RGB', (880, 330 * len(REPRESENTATIVES)), BG)
            draw = ImageDraw.Draw(board)
            for row, look in enumerate(REPRESENTATIVES):
                for col, edition in enumerate(['before', 'after']):
                    image = detail(look, edition, fid, facing)
                    board.paste(image, (col * 440, row * 330 + 20), image)
                    draw.text((col * 440 + 5, row * 330 + 4),
                              f'{"V4" if edition == "before" else "V5"} / {look[9:]} / {facing} / Jump {tick} / {fid}', fill=TEXT)
            frames.append(board)
        save_gif(output, f'seams-jump-before-after-{facing}.gif', frames, False, records,
                 looks=REPRESENTATIVES, nativeFrameIds=jump, facing=facing, scale=2,
                 crop='native-neck-relative', action='single non-looping jump')

    # These are adjacent native source drawings, deliberately separate from
    # the gameplay route. In particular,91 begins the retained second source
    # hop and is never presented as another frame of the standalone Jump.
    source_jump = reference['sourceActions']['jump']
    assert source_jump['fps'] == 24
    for label, boundary_ids in [('64-to-65', list(range(62, 69))),
                                ('90-to-91', list(range(87, 95)))]:
        start = source_jump['frames'].index(boundary_ids[0])
        assert source_jump['frames'][start:start + len(boundary_ids)] == boundary_ids
        frames = []
        for tick, fid in enumerate(boundary_ids):
            board = Image.new('RGB', (880, 350 * len(REPRESENTATIVES)), BG)
            draw = ImageDraw.Draw(board)
            for row, look in enumerate(REPRESENTATIVES):
                for col, edition in enumerate(['before', 'after']):
                    image = detail(look, edition, fid)
                    board.paste(image, (col * 440, row * 350 + 40), image)
                    draw.text((col * 440 + 5, row * 350 + 3),
                              f'{"V4" if edition == "before" else "V5"} / {look[9:]} / native {fid}', fill=TEXT)
                    draw.text((col * 440 + 5, row * 350 + 15),
                              f'SOURCE BOUNDARY {label} / 24fps / not gameplay / tick {tick}', fill=TEXT)
                    draw.text((col * 440 + 5, row * 350 + 27),
                              'Retained second source hop (91-106)' if fid >= 91 else
                              'Sleeve revision65-90; surrounding source poses retained', fill=TEXT)
            frames.append(board)
        save_gif(output, f'source-boundary-{label}-before-after-right.gif', frames, False, records,
                 looks=REPRESENTATIVES, nativeFrameIds=boundary_ids, facing='right', scale=2,
                 crop='native-neck-relative', action='contiguous native source boundary; not gameplay',
                 sourceSequenceOnly=True, retainedSecondHopFrameIds=[fid for fid in boundary_ids if fid >= 91])

    sequence = reference['runJumpSequence']['frames']
    for facing in ['right', 'left']:
        frames = []
        for tick, entry in enumerate(sequence):
            fid = entry['frameId']
            board = Image.new('RGB', (512, 408 * len(REPRESENTATIVES)), BG)
            draw = ImageDraw.Draw(board)
            for row, look in enumerate(REPRESENTATIVES):
                for col, edition in enumerate(['before', 'after']):
                    image = native(look, edition, fid).resize((256, 384), Image.Resampling.LANCZOS)
                    if facing == 'left':
                        image = ImageOps.mirror(image)
                    board.paste(image, (col * 256, row * 408 + 24), image)
                    draw.text((col * 256 + 4, row * 408 + 3),
                              f'{"V4" if edition == "before" else "V5"} / {look[9:]}', fill=TEXT)
                    draw.text((col * 256 + 4, row * 408 + 14),
                              f'{facing} / {entry["action"]} / tick {tick} / native {fid}', fill=TEXT)
            frames.append(board)
        save_gif(output, f'outfits-run-jump-run-before-after-{facing}.gif', frames, True, records,
                 looks=REPRESENTATIVES, nativeFrameIds=[frame['frameId'] for frame in sequence],
                 facing=facing, scale=.5, crop='none; fixed whole native canvas',
                 action='one unchanged run-jump-run sequence repeated for inspection')

    presentation = {
        'format': 'gathria-studio-seam-presentation', 'version': 1,
        'producer': 'scripts/present-studio-side-seams.py', 'producerSha256': sha(Path(__file__)),
        'source': 'Both V4 and V5 are actual production compositor PNGs from the current acceptance run. Every input PNG and decoded RGBA is matched to its report. V5 also passed editable-save reopening and independent CharacterPack atlas decoding.',
        'timing': 'Unchanged native 24fps IDs and controller sequence. Standalone Jump has no GIF loop extension. Full run-jump-run repeats only as a review animation. GIF centisecond durations alternate 40/50ms; no source-frame interpolation or retiming.',
        'sourceBoundaryTiming': 'Two additional non-looping clips use contiguous original source frames62-68 and87-94 at24fps. They are not gameplay clips. Frame91 and later belong to the retained second source hop; their presence in these diagnostic clips does not change the standalone Jump or run-jump-run route.',
        'scale': 'Native shoulder contact sheets and Jump detail track the unchanged neck at integer 2x. Full motion uses a fixed half-size whole canvas. Left is the existing mirror of the right-facing source, not another camera.',
        'visualAcceptance': 'Technical checks are separate from manual visual acceptance. These artifacts expose the revisions for review; they do not certify all mixes or all poses as visually flawless.',
        'limits': ['Right sleeves are revised only in native poses65–90; adjacent64/91 remain explicit review boundaries.',
                   'Source anatomy, head/hand protection, source motion blur and cloth outside recorded local repair scopes are preserved.',
                   'Second-hop sleeve poses91–106 retain V4 and are not claimed fixed; the90-to-91 source-boundary clip explicitly shows retained91–94.',
                   'Static all-sixteen boards show poses67 and81 only. Three representative designs have full native Jump and run-jump-run review.'],
        'reports': [{'look': look, 'file': str((ACCEPTANCE/look/'report.json').relative_to(ROOT)),
                     'sha256': sha(ACCEPTANCE/look/'report.json'),
                     'beforeDirectory': proof(look)['comparison']['beforeFrameDirectory'],
                     'afterDirectory': proof(look)['comparison']['afterFrameDirectory']} for look in looks],
        'outputs': records,
    }
    (output/'presentation.json').write_text(json.dumps(presentation, indent=2)+'\n')
    print(json.dumps({'outputs': len(records), 'files': [record['file'] for record in records]}))


if __name__ == '__main__':
    main()
