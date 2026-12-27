"""Pair original Kling and downloaded outfit frames at their native coordinates."""
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from PIL import Image

QA = Path(__file__).resolve().parent
ASSETS = QA.parent / 'assets/kling'


def jump_frames(frames, style='chalk-sailor'):
    sheet = json.loads((ASSETS / 'index.json').read_bytes())['sheets'][style]['jump']
    pack = QA / 'exports' / style / 'character.zip'
    with ZipFile(pack) as archive, Image.open(ASSETS / sheet['file']) as original:
        manifest = json.loads(archive.read('manifest.json'))
        poses = manifest['animations']['jump']['frames']
        with Image.open(BytesIO(archive.read('spritesheet-3.png'))) as atlas:
            for frame in frames:
                i = frame - 63
                x, y, w, h, left, top = sheet['rects'][i]
                reference = Image.new('RGBA', (512, 768))
                reference.paste(original.crop((x, y, x + w, y + h)), (left, top))
                rect = manifest['frames'][poses[i]]
                if rect['page'] != 3:
                    raise ValueError('Jump frame on unexpected page')
                x, y = rect['x'], rect['y']
                candidate = atlas.crop((x, y, x + 512, y + 768))
                yield frame, reference, candidate
