#!/usr/bin/env python3
"""Encode native GIF comparisons from actual compositor PNGs, not fit previews.
Run scripts/core-look-side-runtime.mjs first. GIFs deliberately repeat the raw
source jump strip for visual inspection; production one-shot motion is unchanged.
"""
import json
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/core-look-release/side/review/runtime'
for identity in ['male','female']:
    with zipfile.ZipFile(ROOT/f'docs/kling-side-workspace/assets/{identity}.source.zip') as z:
        manifest=json.loads(z.read('manifest.json'))
    clip=manifest['animations']['jump'];ids=clip['frames']
    for facing in ['right','left']:
        frames=[]
        for fid in ids:
            sheet=Image.new('RGB',(1024,792),'#eee8dd');d=ImageDraw.Draw(sheet)
            for col,label in enumerate(['before','after']):
                image=Image.open(f'/tmp/core-side-runtime/{identity}/{fid}-{label}.png').convert('RGBA')
                if facing=='left':image=image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                sheet.paste(image,(col*512,24),image)
                name='accepted local male repair' if identity=='male' and label=='after' else 'not adopted female study' if label=='after' else 'existing tailored'
                d.text((col*512+8,7),f'{identity} / {name} / source {fid} / native 1x {facing}',fill='black')
            frames.append(sheet)
        palette_source=Image.new('RGB',(512,396*len(frames)))
        for i,frame in enumerate(frames):palette_source.paste(frame.resize((512,396)),(0,i*396))
        palette=palette_source.quantize(colors=256)
        indexed=[frame.quantize(palette=palette,dither=Image.Dither.NONE) for frame in frames]
        durations=[round((i+1)*100/clip['fps'])*10-round(i*100/clip['fps'])*10 for i in range(len(frames))]
        path=OUT/f'{identity}-jump-{facing}.gif'
        indexed[0].save(path,save_all=True,append_images=indexed[1:],duration=durations,loop=0,disposal=2,optimize=False)
        with Image.open(path) as gif:
            got=[]
            for i in range(gif.n_frames):gif.seek(i);gif.load();got.append(gif.info['duration'])
            assert got==durations
        print(path.relative_to(ROOT),len(ids),'native compositor frames')
