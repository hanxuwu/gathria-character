#!/usr/bin/env python3
"""Create review-only crops from existing native renders; no asset is edited."""
import argparse, importlib.util, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('studio32_review_build',ROOT/'scripts/studio32-male-evening-build.py')
build=importlib.util.module_from_spec(spec);spec.loader.exec_module(build)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--board',choices=['a','b'],required=True)
    parser.add_argument('--run',required=True)
    args=parser.parse_args()
    bank=build.fit.Bank(build.BASE)
    definitions=json.loads((build.SOURCE/f'donors-{args.board}.json').read_text())['items']
    width,height=430,330
    sheet=Image.new('RGB',(width*3,height*4),'#ece6dd')
    draw=ImageDraw.Draw(sheet)
    for row,gid in enumerate(definitions):
        for col,fid in enumerate([0,79,86]):
            image=Image.open(build.PREP/args.run/gid/f'native-{fid}.png').convert('RGBA')
            _,owned=bank.frame(fid);yy,xx=np.where(owned)
            box=(max(0,int(xx.min())-24),max(0,int(yy.min())-24),min(image.width,int(xx.max())+25),min(image.height,int(yy.max())+25))
            cropped=image.crop(box)
            if cropped.width>width-16 or cropped.height>height-36:
                cropped.thumbnail((width-16,height-36),Image.Resampling.LANCZOS)
            x,y=col*width,row*height
            sheet.paste(cropped,(x+(width-cropped.width)//2,y+30),cropped)
            draw.text((x+8,y+8),f'{gid} / {fid}',fill='#332a26')
    path=build.DOCS/f'board-{args.board}-cloth-review.png'
    path.parent.mkdir(parents=True,exist_ok=True);sheet.save(path)
    print(path)

if __name__=='__main__':main()
