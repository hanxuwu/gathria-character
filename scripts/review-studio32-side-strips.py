#!/usr/bin/env python3
"""Consecutive jump-phase samples decoded from each published review GIF."""
import hashlib,json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'docs/kling-studio-side/review'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',16)
rows=[]
for group in json.loads((ROOT/'docs/kling-studio-side/catalog.json').read_text())['groups']:
    name=f'{group["character"]}-{group["collection"]}'
    meta=json.loads((OUT/f'{name}-presentation.json').read_text());assert meta['passed']
    f=next(f for f in meta['files']if f['sequence']=='four-actions'and f['facing']=='right');gif=ROOT/f['file'];assert sha(gif)==f['sha256']
    r=json.loads((ROOT/f'docs/kling-studio-side/acceptance/{group["presets"][0]["id"]}/report.json').read_text())
    actions=r['actions'];start=len(actions['idle']['frames'])+2*len(actions['walk']['frames'])+2*len(actions['run']['frames'])
    steps=list(range(0,16,2));cells=[0,2,5,7];sheet=Image.new('RGB',(1280,1100),(238,233,223));draw=ImageDraw.Draw(sheet)
    with Image.open(gif)as im:
        for row,cell in enumerate(cells):
            draw.text((5,row*275+2),group['presets'][cell]['name'],font=font,fill='#353d3c')
            for col,step in enumerate(steps):
                index=start+step;im.seek(index);x=(cell%4)*264+4;y=(cell//4)*420+101
                sprite=im.convert('RGB').crop((x,y,x+256,y+384)).resize((160,240),Image.Resampling.LANCZOS)
                sheet.paste(sprite,(col*160,row*275+33));draw.text((col*160+3,row*275+17),f'jump +{step} / native {f["sourceFrameIds"][index]}',font=ImageFont.load_default(),fill='#353d3c')
    out=OUT/f'{name}-jump-sequence.jpg';sheet.save(out,quality=95)
    rows.append({'file':str(out.relative_to(ROOT)),'sha256':sha(out),'gif':f['file'],'gifSha256':f['sha256'],'cells':cells,'jumpPositions':steps,'timeBetweenSamplesMs':1000/12})
(OUT/'sequence-samples.json').write_text(json.dumps({'producerSha256':sha(Path(__file__)),'samples':rows,'scope':'Decoded GIF samples every two native ticks; no character warp or replacement drawing.'},indent=2)+'\n')
print('4 decoded-GIF jump sequence sheets written')
