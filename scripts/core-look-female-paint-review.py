#!/usr/bin/env python3
"""Present and reject an unregistered imagegen crop; never changes runtime art."""
from pathlib import Path
import hashlib,json
import numpy as np
from PIL import Image,ImageDraw
from kling_wardrobe_common import protected_mask

R=Path(__file__).resolve().parents[1]
A=R/'artwork/core-look-release/female/neckline-paint'
O=R/'docs/core-look-release/female/neckline-paint'
O.mkdir(parents=True,exist_ok=True)
T=Path('/tmp/core-look-release/female/day/v9')
BOX=(300,480,480,650)
BG='#eee9df'
raw=Image.open(A/'imagegen-f90-neck-raw.png').convert('RGBA')
source=Image.open(A/'source-f90-full.png').convert('RGBA')
crop=source.crop(BOX)
# Display normalization only: no painting, local warp, mask inference, or permission.
normalized=raw.resize(crop.size,Image.Resampling.LANCZOS)
normalized.save(O/'imagegen-f90-native-size.png')
illustrative=source.copy();illustrative.paste(normalized,BOX[:2])
illustrative.save(O/'rejected-whole-crop-paste-f90.png')

def flat(im):
 b=Image.new('RGBA',im.size,BG);b.alpha_composite(im);return b.convert('RGB')

board=Image.new('RGB',(crop.width*8,crop.height*4+36),BG)
d=ImageDraw.Draw(board)
for c,(label,im) in enumerate([('Current V9 / native crop',crop),('REJECTED: generated / normalized',normalized)]):
 board.paste(flat(im).resize((crop.width*4,crop.height*4),Image.Resampling.NEAREST),(c*crop.width*4,36))
 d.text((c*crop.width*4+8,10),label,fill='#283c32')
board.save(O/'neckline-current-imagegen-native-4x.png')

full=Image.new('RGB',(source.width*2,source.height+36),BG);d=ImageDraw.Draw(full)
for c,(label,im) in enumerate([('Current V9 / native full frame90',source),('REJECTED / whole generated crop pasted',illustrative)]):
 full.paste(flat(im),(c*source.width,36));d.text((c*source.width+8,10),label,fill='#283c32')
full.save(O/'neckline-full-frame90-before-after-1x.png')

# The short native-time clip exposes that a single locally plausible image
# does not constitute a pose-consistent repair. Other four frames are untouched.
frames=[]
for fid in [88,89,90,91,92]:
 current=Image.open(T/f'{fid}.png').convert('RGBA')
 proposed=illustrative if fid==90 else current
 board=Image.new('RGB',(704,552),BG);d=ImageDraw.Draw(board)
 for c,(label,im) in enumerate([('Current V9',current),('REJECTED / only f90 generated',proposed)]):
  board.paste(flat(im).resize((352,528),Image.Resampling.LANCZOS),(c*352,24))
  d.text((c*352+8,6),f'{label} / {fid}',fill='#283c32')
 frames.append(board)
sample=Image.new('RGB',(704,552*len(frames)))
for i,im in enumerate(frames):sample.paste(im,(0,552*i))
palette=sample.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
q=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in frames]
q[0].save(O/'rejected-f90-neighbor-jump-study.gif',save_all=True,append_images=q[1:],duration=[40,40,50,40,40],loop=0,disposal=2,optimize=False)

orig=np.array(source);after=np.array(illustrative);diff=np.any(orig!=after,axis=2)
regs={f['frameId']:f for f in json.loads((R/'docs/kling-wardrobe/registration/female.json').read_text())['frames']}
protect=protected_mask(regs[90]);outside=np.ones(diff.shape,bool);outside[BOX[1]:BOX[3],BOX[0]:BOX[2]]=False
report={
 'format':'gathria-female-neckline-imagegen-study','version':1,
 'status':'REJECTED_LOCAL_ART_PROMISING_BUT_SKIN_AND_REGISTRATION_NOT_PRESERVED',
 'runtimeIntegrated':False,'permissionsChanged':False,'frameId':90,'crop':list(BOX),
 'sourceDimensions':list(source.size),'rawGeneratedDimensions':list(raw.size),
 'displayMethod':'Generated crop resized once to original180x170 and pasted without masks, solely to expose fidelity failure. This is NOT production art.',
 'rawGeneratedSha256':hashlib.sha256((A/'imagegen-f90-neck-raw.png').read_bytes()).hexdigest(),
 'fullFrameChangedPixels':int(diff.sum()),'protectedHeadHandsChangedPixels':int((diff&protect).sum()),
 'alphaChangedPixels':int((orig[:,:,3]!=after[:,:,3]).sum()),'outsideCropChangedPixels':int((diff&outside).sum()),
 'visualFinding':'The narrow coral binding removes the gray edge locally, but generation redraws skin, garment shading, silhouette alpha and neck boundary. A single-frame crop is not a stable animation repair.',
 'temporalEvidence':'Native source frames88-92; only90 receives rejected crop, intentionally exposing local discontinuity. Five-frame study loops for inspection; not a gameplay jump export.',
 'approvedChanges':'None. Existing V9 bank and source frame remain unchanged.',
 'nextArtRequirement':'A manually registered collar-only repaint with individually reviewed clothing ownership for every affected pose; retain exact source skin, head, silhouette and existing action clock.'}
(A/'review.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False))
