from pathlib import Path
import json,zipfile,io
from PIL import Image,ImageDraw
import numpy as np
from kling_wardrobe_common import ROOT,load_source
OUT=ROOT/'docs/core-look-release/male'
NATIVE=Path('/tmp/core-look-male/inspection-native');NATIVE.mkdir(parents=True,exist_ok=True);OUT.mkdir(parents=True,exist_ok=True)
raw,manifest,config,frames=load_source('male')
FIDS=[55,56,59,62,63,89,102,106,108,110]
def read_some(path):
 with zipfile.ZipFile(path) as z:
  m=json.loads(z.read('manifest.json'));pages=[np.array(Image.open(io.BytesIO(z.read(p['file']))).convert('RGBA')) for p in m['pages']];masks=[np.array(Image.open(io.BytesIO(z.read(p['maskFile']))).convert('RGBA'))[:,:,3]>0 for p in m['pages']];result={}
  for f in m['frames']:
   if f['frameId'] not in FIDS:continue
   r=f['rect'];o=f['offset'];crop=np.s_[r['y']:r['y']+r['height'],r['x']:r['x']+r['width']];dest=np.s_[o['y']:o['y']+r['height'],o['x']:o['x']+r['width']];a=np.zeros((1056,704,4),np.uint8);owned=np.zeros((1056,704),bool);a[dest]=pages[f['page']][crop];owned[dest]=masks[f['page']][crop];result[f['frameId']]=(a,owned)
  return m,result
banks={k:read_some(ROOT/'docs/kling-wardrobe/garments/male'/f'{k}.zip')[1] for k in ['teal-camp-shirt-v4','teal-camp-shirt-v5','navy-suit-jacket-v6','ochre-chinos-v1','navy-suit-trousers-v1']}
for name in ['teal-camp-shirt-v4','teal-camp-shirt-v5','navy-suit-jacket-v6']:
 bottom='ochre-chinos-v1' if name.startswith('teal') else 'navy-suit-trousers-v1'
 for fid in FIDS:
  c=frames[fid].copy()
  for item in [bottom,name]:
   a,m=banks[item][fid];c[m]=a[m]
  Image.fromarray(c).save(NATIVE/f'{name}-{fid}.png')
 for fids,label in [(FIDS[:5],'run'),(FIDS[5:],'jump')]:
  board=Image.new('RGB',(352*5,560),'#eee9df');d=ImageDraw.Draw(board)
  for i,fid in enumerate(fids):
   im=Image.open(NATIVE/f'{name}-{fid}.png');im=im.resize((352,528),Image.Resampling.LANCZOS);board.paste(im,(i*352,32),im);d.text((i*352+5,10),f'{name} / {fid}',fill='#303030')
  board.save(OUT/f'inspect-{name}-{label}.png')
print('Rendered original male difficult frames')
