#!/usr/bin/env python3
"""GIFs from independently exported production frames; no authoring substitutes."""
import hashlib
import json
from pathlib import Path
from functools import lru_cache
from PIL import Image,ImageDraw,ImageOps

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/kling-studio-shoulders/review'
OUT.mkdir(parents=True,exist_ok=True)
REG={f['frameId']:f for f in json.loads((ROOT/'artwork/kling-side-expansion/templates/male.registration.json').read_text())['frames']}
LOOKS=['studio32-chalk-sailor','studio32-celestial-chart','studio32-harlequin-theatre']
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

@lru_cache(maxsize=16)
def proof(look,edition):
    folder='kling-studio-side' if edition=='before' else 'kling-studio-shoulders'
    r=json.loads((ROOT/f'docs/{folder}/acceptance/{look}/report.json').read_text())
    if edition=='after':
        for p,h in {**r['codeSha256'],**r['inputsSha256']}.items():assert sha(ROOT/p.lstrip('/'))==h
    return r

@lru_cache(maxsize=500)
def native(look,edition,fid):
    r=proof(look,edition);p=ROOT/r['temporary']/'frames'/f'{fid}.png'
    assert sha(p)==next(f['pngSha256']for f in r['frameHashes']if f['frameId']==fid)
    return Image.open(p).convert('RGBA')

records=[]
def save(name,frames,loop):
    palette_sheet=Image.new('RGB',(256,128*len(frames)))
    for i,im in enumerate(frames):
        small=im.copy();small.thumbnail((256,128));palette_sheet.paste(small,(0,i*128))
    palette=palette_sheet.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
    indexed=[im.quantize(palette=palette,dither=Image.Dither.NONE)for im in frames]
    durations=[round((i+1)*100/24)*10-round(i*100/24)*10 for i in range(len(frames))]
    path=OUT/name
    indexed[0].save(path,save_all=True,append_images=indexed[1:],duration=durations,optimize=False,disposal=2,**({'loop':0}if loop else{}))
    with Image.open(path)as gif:
        assert gif.n_frames==len(frames)
        actual=[]
        for i in range(gif.n_frames):gif.seek(i);actual.append(gif.info['duration']);gif.load()
        assert actual==durations and ('loop'in gif.info)==loop
    records.append({'file':str(path.relative_to(ROOT)),'sha256':sha(path),'frames':len(frames),'durationMs':sum(durations),'loop':loop})

reference=proof(LOOKS[0],'after')
for look in LOOKS:
    for edition in ['before','after']:
        p=proof(look,edition)
        assert p['actions']==reference['actions'] and p['runJumpSequence']==reference['runJumpSequence']

for action in ['run','jump']:
    frames=[]
    for index,fid in enumerate(reference['actions'][action]['frames']):
        board=Image.new('RGB',(880,3*330),'#eee8dd');d=ImageDraw.Draw(board)
        p=REG[fid]['points']['neck'];box=(round(p['x'])-115,round(p['y'])-35,round(p['x'])+105,round(p['y'])+120)
        for row,look in enumerate(LOOKS):
            for col,edition in enumerate(['before','after']):
                im=native(look,edition,fid).crop(box).resize((440,310),Image.Resampling.NEAREST)
                board.paste(im,(col*440,row*330+20),im)
                d.text((col*440+5,row*330+4),f'{edition.upper()} / {look[9:]} / {action} / {fid}',fill='#302b25')
        frames.append(board)
    save(f'shoulders-{action}-before-after-right.gif',frames,action=='run')
    if action=='jump':
        frames[reference['actions'][action]['frames'].index(73)].save(OUT/'raised-shoulders-before-after.png')

sequence=reference['runJumpSequence']['frames']
for facing in ['right','left']:
    frames=[]
    for tick,entry in enumerate(sequence):
        fid=entry['frameId'];board=Image.new('RGB',(512,2*408),'#eee8dd');d=ImageDraw.Draw(board)
        for row,look in enumerate(LOOKS[:2]):
            for col,edition in enumerate(['before','after']):
                im=native(look,edition,fid).resize((256,384),Image.Resampling.LANCZOS)
                if facing=='left':im=ImageOps.mirror(im)
                board.paste(im,(col*256,row*408+24),im)
                d.text((col*256+4,row*408+3),f'{edition.upper()} / {look[9:]}',fill='#302b25')
                d.text((col*256+4,row*408+14),f'{facing} / {entry["action"]} / tick {tick} / frame {fid}',fill='#302b25')
        frames.append(board)
    save(f'outfits-run-jump-run-before-after-{facing}.gif',frames,True)

report={'format':'gathria-studio-shoulder-presentation','version':1,'producerSha256':sha(Path(__file__)),'source':'Actual production compositor PNGs, validated against full-frame save/reopen and independent CharacterPack decode reports. Baseline V1 PNG hashes are checked against the frozen previous acceptance.','timing':'Unchanged 24fps controller sequence. Jump detail plays once; whole run-jump-run review repeats. GIF centisecond durations alternate 40/50ms.','scale':'Detail crops track the unchanged native neck only for inspection and use integer 2x. Full motion uses a fixed 0.5x whole-canvas scale. Left is a mirrored view.','outputs':records}
(OUT/'presentation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'gifs':len(records),'outputs':[r['file']for r in records]}))
