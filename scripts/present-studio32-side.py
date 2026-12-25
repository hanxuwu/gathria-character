#!/usr/bin/env python3
"""Review grids from production-rendered, save/export-verified native frames.

Only display scaling, mirroring, labels and a matte are applied. Action showcase
cuts are explicit; run-jump-run uses the actual existing controller sequence.
"""
import argparse,hashlib,json,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageOps
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'docs/kling-studio-side/review'
p=argparse.ArgumentParser(description=__doc__);p.add_argument('--group',required=True,choices=[f'{s}-{c}'for s in ['male','female']for c in ['studio-day','studio-evening']]);a=p.parse_args()
sex,collection=a.group.split('-',1)
group=next(g for g in json.loads((ROOT/'docs/kling-studio-side/catalog.json').read_text())['groups']if(g['character'],g['collection'])==(sex,collection))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def js(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
OUT.mkdir(parents=True,exist_ok=True);metadata=OUT/f'{a.group}-presentation.json';js(metadata,{'passed':False,'group':a.group})
verified={}
def verify(path,h):
    path=ROOT/path.lstrip('/')
    if path not in verified:verified[path]=sha(path)
    assert verified[path]==h,f'Stale evidence {path}'
reports=[];images={};reports_sha={}
for preset in group['presets']:
    path=ROOT/f'docs/kling-studio-side/acceptance/{preset["id"]}/report.json';r=json.loads(path.read_text());reports_sha[str(path.relative_to(ROOT))]=sha(path)
    assert r['selection']==preset['selection'] and r['character']==sex
    for file,h in {**r['codeSha256'],**r['inputsSha256']}.items():verify(file,h)
    for f in r['frameHashes']:
        path=ROOT/r['temporary']/'frames'/f'{f["frameId"]}.png';verify(str(path.relative_to(ROOT)),f['pngSha256'])
        image=Image.open(path).convert('RGBA');assert image.size==(512,768);assert hashlib.sha256(image.tobytes()).hexdigest()==f['rgbaSha256']
        images[preset['id'],f['frameId']]=image.resize((256,384),Image.Resampling.LANCZOS)
    assert all(r['actions']==old['actions']for old in reports);reports.append(r)
font_path='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
if not Path(font_path).exists():font_path='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
font=ImageFont.truetype(font_path,16);title=ImageFont.truetype(font_path,22)
W,H=1056,916;CW,CH=264,420;matte=(238,233,223);ink=(53,61,60)
labels={'idle':'站立','walk':'走路','run':'跑步','jump':'单次跳跃'}
def canvas(frame_id,action,facing,position=0,total=1,kind='四动作分段展示'):
    result=Image.new('RGB',(W,H),matte);d=ImageDraw.Draw(result)
    d.text((14,9),f'Kling {"男"if sex=="male"else"女"}版侧视 · {group["name"].split(" · ")[-1]}',fill=ink,font=title)
    d.text((14,42),f'{kind} · {labels.get(action,action)} · {"向右"if facing=="right"else"向左"} · {position+1:03}/{total:03}',fill=ink,font=font)
    for i,preset in enumerate(group['presets']):
        x=(i%4)*CW+4;y=(i//4)*CH+76
        d.text((x+6,y),preset['name'],fill=ink,font=font)
        im=images[preset['id'],frame_id]
        if facing=='left':im=ImageOps.mirror(im)
        result.paste(im,(x,y+25),im)
    return result
# Fixed per-group palette includes every unique native pose and all labels.
training=[]
for fid in sorted({fid for _,fid in images}):training.append(canvas(fid,'run','right',fid,120).resize((264,229),Image.Resampling.BOX))
sheet=Image.new('RGB',(264*8,229*math.ceil(len(training)/8)),matte)
for n,im in enumerate(training):sheet.paste(im,((n%8)*264,(n//8)*229))
palette=sheet.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
show=[]
for action in ['idle','walk','run','jump']:
    clip=reports[0]['actions'][action];assert clip['fps']==24
    for fid in clip['frames']*(2 if action in ('walk','run')else 1):show.append({'frameId':fid,'action':action})
flow=reports[0]['runJumpSequence'];assert flow['fps']==24
sequences=[('four-actions',show,['right','left'],False),('run-jump-run',flow['frames'],['right'],True)]
files=[]
for kind,seq,facings,loop in sequences:
    durations=[(int((i+1)*100/24+.5)-int(i*100/24+.5))*10 for i in range(len(seq))]
    for facing in facings:
        frames=[canvas(f['frameId'],f['action'],facing,i,len(seq),'真实跑→跳→跑衔接'if kind=='run-jump-run'else'四动作分段展示').quantize(palette=palette,dither=Image.Dither.NONE)for i,f in enumerate(seq)]
        path=OUT/f'{a.group}-{kind}-{facing}.gif'
        options={'loop':0}if loop else{}
        frames[0].save(path,save_all=True,append_images=frames[1:],duration=durations,disposal=2,optimize=False,**options)
        with Image.open(path)as im:
            assert im.n_frames==len(seq),(im.n_frames,len(seq));assert ('loop'in im.info)==loop
            actual=[]
            for i in range(im.n_frames):im.seek(i);actual.append(im.info['duration'])
            assert actual==durations
        files.append({'file':str(path.relative_to(ROOT)),'sha256':sha(path),'bytes':path.stat().st_size,'sequence':kind,'facing':facing,'frames':len(seq),'durationsMs':durations,'loop':loop,'sourceFrameIds':[f['frameId']for f in seq]})
        print(path.name,path.stat().st_size,flush=True)
# View paired original and side idle, using constant scaling per source view.
overview=canvas(0,'idle','right');overview.save(OUT/f'{a.group}-overview.jpg',quality=94)
paired=Image.new('RGB',(1056,1690),matte);d=ImageDraw.Draw(paired);d.text((15,8),'原视角 / 侧视 · 同款独立适配 · 固定显示比例',font=title,fill=ink)
preview_index=json.loads((ROOT/'src/wardrobe/outfit-previews/index.json').read_text())
for i,preset in enumerate(group['presets']):
    x=(i%2)*528;y=(i//2)*410+40;d.text((x+12,y),preset['name'],font=font,fill=ink)
    original=next(p for p in preview_index['previews']if p['character']==sex and p['presetId']==preset['id'])
    path=ROOT/original['nativeFile'].lstrip('/');verify(original['nativeFile'],original['nativeSha256'])
    left=Image.open(path).convert('RGBA').resize((256,384),Image.Resampling.LANCZOS);right=images[preset['id'],0]
    paired.paste(left,(x+4,y+24),left);paired.paste(right,(x+268,y+24),right)
paired.save(OUT/f'{a.group}-two-views.jpg',quality=94)
with Image.open(OUT/f'{a.group}-four-actions-right.gif')as right,Image.open(OUT/f'{a.group}-four-actions-left.gif')as left:
    for index in range(right.n_frames):
        right.seek(index);left.seek(index)
        r=np.array(right.convert('RGB'));l=np.array(left.convert('RGB'))
        for cell in range(8):
            x=(cell%4)*CW+4;y=(cell//4)*CH+101
            assert np.array_equal(r[y:y+384,x:x+256][:,::-1],l[y:y+384,x:x+256]),(index,cell)
js(metadata,{'passed':True,'group':a.group,'producerSha256':sha(Path(__file__)),'reportsSha256':reports_sha,'files':files,'scope':'Production-rendered native poses. Constant half-size presentation and one global palette. Four-actions is a labeled hard-cut one-shot showcase. Run-jump-run replays the existing controller and loops the review, not the basic jump. Left is a horizontal reflection, not a new source camera.'})
