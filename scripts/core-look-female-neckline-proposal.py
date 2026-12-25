#!/usr/bin/env python3
"""Review-only, source-bound mixed-edge proposal. Does not change any permissions or bank."""
import sys,hashlib,json
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image,ImageDraw
from importlib.machinery import SourceFileLoader
from kling_wardrobe_common import load_source,protected_mask,sha
R=Path(__file__).resolve().parents[1];OUT=R/'docs/core-look-release/female/neckline-proposal';ART=R/'artwork/core-look-release/female';OUT.mkdir(parents=True,exist_ok=True);ART.mkdir(parents=True,exist_ok=True)
legacy=SourceFileLoader('female_finish',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
sb,manifest,config,source=load_source('female');rp=R/'docs/kling-wardrobe/registration/female.json';rb=rp.read_bytes();regs={r['frameId']:r for r in json.loads(rb)['frames']}
# These crops are visual review windows, not runtime permission. The proposal
# deliberately retains ambiguity: spatial/color adjacency does not prove cloth.
windows={90:(355,545,437,583),102:(355,580,437,618)}
report={'format':'gathria-female-neckline-review-only-proposal','version':1,'sourceSha256':sha(sb),'registrationSha256':sha(rb),'runtimePermissionsChanged':False,'garmentsChanged':False,'status':'REJECTED_INSUFFICIENT_IMPROVEMENT_MIXED_SKIN_EDGE','method':'Two-pixel exterior band of existing ownership within explicitly listed lower-neck review windows; warm-gray source candidates are softened toward existing neighboring cloth. This is a color/geometry proposal, not proof that mixed pixels contain no skin. Native source remains unchanged.','items':[]}
allboards=[]
for item in ['coral-daydress-v9','ivory-wedding-dress-v9']:
 bank=R/f'docs/kling-wardrobe/garments/female/{item}.zip';m,frames=legacy.read_bank(bank.read_bytes());rows=[];records=[]
 for fid,box in windows.items():
  src=source[fid];patch,own=frames[fid];head=protected_mask({'protected':[p for p in regs[fid]['protected'] if p['label']=='head']});hands=protected_mask({'protected':[p for p in regs[fid]['protected'] if p['label']!='head']})
  roi=np.zeros(own.shape,bool);l,t,r,b=box;roi[t:b,l:r]=True
  red,green,blue=np.moveaxis(src[:,:,:3].astype(float),2,0)
  candidates=roi&head&~hands&~own&(nd.distance_transform_edt(~own)<=2)&(src[:,:,3]==255)&(red-green>29)&(red-green<=36)&(red-blue<=59)&(red>80)
  proposed=legacy.cloth_color(src,patch,own,candidates)
  strength=np.clip((37-(red-green))/8,.1,1)
  proposed[candidates,:3]=np.rint(src[candidates,:3]*(1-strength[candidates,None])+proposed[candidates,:3]*strength[candidates,None]).astype(np.uint8)
  before=src.copy();before[own]=patch[own];after=before.copy();after[candidates]=proposed[candidates]
  assert np.array_equal(before[~candidates],after[~candidates]);assert np.array_equal(before[:,:,3],after[:,:,3]);assert not np.any(candidates&hands)
  Image.fromarray(before).save(OUT/f'{item}-{fid}-current.png');Image.fromarray(after).save(OUT/f'{item}-{fid}-proposal.png')
  crop=(345,box[1]-18,450,box[3]+12)
  board=Image.new('RGB',(3*420,300),'#eee9df');d=ImageDraw.Draw(board)
  overlay=before.copy();overlay[candidates,:3]=[0,210,255]
  for k,(label,img) in enumerate([('SOURCE',src),('CURRENT V9',before),('PROPOSAL ONLY',after)]):
   im=Image.fromarray(img).crop(crop);bg=Image.new('RGBA',im.size,'#eee9df');bg.alpha_composite(im);shown=bg.convert('RGB').resize((420,272),Image.Resampling.NEAREST);board.paste(shown,(k*420,28));d.text((k*420+8,8),f'{item} / {fid} / {label}',fill='#333')
  board.save(OUT/f'{item}-{fid}-review-4x.png');Image.fromarray(overlay).crop(crop).resize((420,272),Image.Resampling.NEAREST).save(OUT/f'{item}-{fid}-proposal-mask-4x.png');allboards.append(board)
  records.append({'frameId':fid,'window':list(box),'candidatePixels':int(candidates.sum()),'runs':legacy.runs(candidates),'sourceFrameSha256':sha(src.tobytes()),'currentRgbaSha256':sha(before.tobytes()),'proposalRgbaSha256':sha(after.tobytes()),'outsideProposalExact':True,'alphaExact':True,'handsExact':True,'skinGuarantee':False})
 report['items'].append({'id':item,'bankSha256':sha(bank.read_bytes()),'profile':m.get('necklinePermissionProfile'),'frames':records})
combined=Image.new('RGB',(1260,300*len(allboards)),'#eee9df')
for n,b in enumerate(allboards):combined.paste(b,(0,n*300))
combined.save(OUT/'review.png');(ART/'neckline-proposal.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps([{'id':i['id'],'frames':[(f['frameId'],f['candidatePixels'])for f in i['frames']]}for i in report['items']]))
