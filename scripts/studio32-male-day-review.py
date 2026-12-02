#!/usr/bin/env python3
"""Layout actual authored native frames for inspection, without retouching."""
from pathlib import Path
import argparse,json
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
def main():
 p=argparse.ArgumentParser();p.add_argument('--run',required=True);p.add_argument('--stage',choices=['prototype','full'],default='prototype');args=p.parse_args()
 source=ROOT/'artwork/kling-studio-32/male-day/source';prepared=Path('/tmp/studio32-male-day/prepared')/args.run/args.stage
 out=Path('/tmp/studio32-male-day/review')/args.run if args.stage=='prototype'else ROOT/'docs/kling-studio-32/male-day';out.mkdir(parents=True,exist_ok=True)
 items={}
 for board in ['a','b']:items.update(json.loads((source/f'board-{board}-donors.json').read_text())['items'])
 for label,ids in [('standing',[0]),('difficult',[51,79,86,104])]:
  entries=[(gid,d,fid)for gid,d in items.items()for fid in ids];cols=4;cw,ch=352,558
  sheet=Image.new('RGB',(cw*cols,ch*((len(entries)+cols-1)//cols)),'#eee8dd');draw=ImageDraw.Draw(sheet)
  for i,(gid,d,fid)in enumerate(entries):
   frame=prepared/gid/f'native-{fid}.png';x=i%cols*cw;y=i//cols*ch;im=Image.open(frame).convert('RGBA').resize((352,528),Image.Resampling.LANCZOS)
   sheet.paste(im,(x,y+30),im);draw.text((x+8,y+8),d['name']+' / '+str(fid),fill='#302b28')
  sheet.save(out/f'eight-{label}-{args.stage}.jpg',quality=95)
 print(out)
if __name__=='__main__':main()
