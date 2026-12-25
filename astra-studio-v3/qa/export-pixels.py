"""Verify each downloaded action against its native frames in one CharacterPack."""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

folder = Path(sys.argv[1])
samples = json.loads(sys.argv[2])
paper = (251, 249, 244)
size = (384, 576)
matte = Image.new('RGB', size, paper)
checks = {}
frames = {}
bounds = {}

def rgb_error(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3

def native_rgb(frame):
    bg = Image.new('RGB', frame.size, paper)
    bg.paste(frame, mask=frame.getchannel('A'))
    return bg

with zipfile.ZipFile(folder / 'character.zip') as archive:
    manifest = json.loads(archive.read('manifest.json'))
    sheets = [manifest['spritesheet'], *manifest['additionalSheets']]
    for page, sheet in enumerate(sheets):
        with Image.open(io.BytesIO(archive.read(sheet['file']))) as atlas:
            assert atlas.mode == 'RGBA' and atlas.size == (3584, 3072)
            for f in manifest['frames']:
                if f['page'] != page:
                    continue
                assert (f['width'], f['height']) == (512, 768)
                x, y = f['x'], f['y']
                frame = atlas.crop((x, y, x + 512, y + 768))
                box = frame.getbbox()
                assert box and box[0] > 0 and box[1] > 0 and box[2] < 512 and box[3] < 768, (f, box)
                assert frame.getchannel('A').getextrema() == (0, 255)
                bounds[f['id']] = box
                frames[f['id']] = native_rgb(frame)
assert len(frames) == 112

for clip, index in samples.items():
    sequence = manifest['animations'][clip]['frames']
    with Image.open(folder / (clip + '.png')) as png:
        assert png.format == 'PNG' and png.size == (512, 768) and png.mode == 'RGBA'
        hist = png.getchannel('A').histogram()
        assert hist[0] > 100000 and hist[-1] > 10000 and sum(hist[1:-1]) > 100
        # Rasterization at a different atlas offset can change edge pixels.
        error = rgb_error(native_rgb(png), frames[sequence[index - 1]])
        assert error <= .02, (clip, index, error)
        still = dict(size=png.size, mode=png.mode, bounds=png.getbbox(), frame=index,
                     transparent=hist[0], opaque=hist[-1], partial=sum(hist[1:-1]),
                     meanRGBErrorVsPack=round(error, 5))
        if clip == 'run' and folder.name == 'royal-acanthus':
            purple = sum(n for n, (r, g, b, a) in png.getcolors(512*768)
                         if a > 230 and r > g + 30 and b > g + 38 and b > r)
            assert purple > 500
            still['violetPixels'] = purple
    seen, delays, errors, limits = set(), [], [], []
    with Image.open(folder / (clip + '.gif')) as gif:
        assert gif.format == 'GIF' and gif.size == size and gif.info['loop'] == 0
        assert gif.n_frames == len(sequence)
        for i, frame_id in enumerate(sequence):
            gif.seek(i)
            delays.append(gif.info['duration'])
            assert abs(sum(delays) - 1000*(i+1)/24) <= 5.01
            assert gif.tile[0][1] == (0, 0, *size) and gif.disposal_method == 1
            rgb = gif.convert('RGB')
            assert rgb.getpixel((0, 0)) == paper
            seen.add(hashlib.sha256(rgb.tobytes()).digest())
            box = ImageChops.difference(rgb, matte).getbbox()
            limits.append(max(abs(a - .75*b) for a, b in zip(box, bounds[frame_id])))
            scaled = frames[frame_id].resize(size, Image.Resampling.LANCZOS)
            errors.append(rgb_error(rgb, scaled))
        assert len(seen) == len(sequence), (clip, len(seen))
        assert max(limits) <= 3 and max(errors) < 3, (clip, max(limits), max(errors))
        motion = dict(size=size, distinctFrames=len(seen), loop='infinite', matte='#fbf9f4',
                      durationMs=sum(delays), delaysMs=delays, maxBoundsErrorPx=max(limits),
                      maxMeanRGBErrorVsPack=round(max(errors), 5))
    checks[clip] = dict(png=still, gif=motion)
print(json.dumps(dict(actions=checks, verifiedPackFrames=len(bounds))))
