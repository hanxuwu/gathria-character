#!/usr/bin/env python3
"""Contact sheets of actual authored native frames; no character repainting."""
from pathlib import Path
import argparse,json
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
def main():
 p=argparse.ArgumentParser();p.add_argument('--stage',choices=['prototype','full'],default='prototype');args=p.parse_args()
 source=ROOT/'artwork/kling-atelier-24/male-day/source';prepared=Path('/tmp/atelier24-male-day/prepared')/args.stage;out=ROOT/'docs/kling-atelier-24/male-day';out.mkdir(parents=True,exist_ok=True)
 items={}
 for board in ['a','b']:items.update(json.loads((source/f'board-{board}-donors.json').read_text())['items'])
 for label,ids,cols in [('standing',[0],3),('difficult',[51,59,86,104],4)]:
  entries=[(gid,d,fid)for gid,d in items.items()for fid in ids];cw,ch=352,558
  sheet=Image.new('RGB',(cw*cols,ch*((len(entries)+cols-1)//cols)),'#eee8dd');draw=ImageDraw.Draw(sheet)
  for i,(gid,d,fid)in enumerate(entries):
   refined=Path('/tmp/atelier24-male-day/refinement')/args.stage/gid/f'native-{fid}.png'
   frame=refined if refined.exists() else prepared/gid/f'native-{fid}.png'
   x=i%cols*cw;y=i//cols*ch;im=Image.open(frame).convert('RGBA').resize((352,528),Image.Resampling.LANCZOS)
   sheet.paste(im,(x,y+30),im);draw.text((x+8,y+8),d['name']+' / '+str(fid),fill='#302b28')
  sheet.save(out/f'six-{label}-{args.stage}.png')
 print(out)
if __name__=='__main__':main()
