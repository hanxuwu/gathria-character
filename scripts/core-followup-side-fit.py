#!/usr/bin/env python3
"""Source-bound painted sleeve follow-up; generated anatomy is never sampled."""
from __future__ import annotations
import copy, importlib.util, json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as ndi
from kling_side_authoring import ROOT,load_context,sha

A=ROOT/'artwork/core-look-followup/side';O=ROOT/'docs/core-look-followup/side'
YY,XX=np.indices((768,512))
def module(name,path):
 s=importlib.util.spec_from_file_location(name,ROOT/'scripts'/path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
core=module('followup_core_side','core-look-side-fit.py');sleeves=core.sleeves;bank=core.bank
TRACE=[(193,423),(201,427),(208,422),(219,420),(229,423),(239,430),(249,440),(254,449),(256,470),(254,489),(258,510),(256,520),(233,525),(208,520),(201,512),(204,493),(193,484),(188,474),(183,469),(184,466),(189,458),(192,449),(194,440),(194,430)]
CONTROLS={
52:[[244,431],[191,460],[231,484]],
53:[[241,433],[189,463],[230,487]],
54:[[238,418],[191,451],[233,475]],
55:[[232,413],[267,430],[242,454]],
56:[[251,416],[191,411],[184,454]],
57:[[253,415],[186,402],[174,448]],
58:[[257,426],[184,402],[174,450]],
59:[[255,437],[184,401],[176,455]],
60:[[250,445],[186,410],[179,460]],
61:[[245,450],[179,414],[172,466]],
62:[[242,430],[180,418],[176,467]],
63:[[235,392],[177,398],[195,441]],
64:[[229,343],[173,348],[193,393]],
65:[[226,303],[171,318],[192,355]],
66:[[224,279],[173,294],[196,330]],
67:[[222,252],[174,274],[196,309]],
68:[[223,247],[166,268],[190,310]],
69:[[224,252],[164,267],[184,315]],
70:[[225,267],[164,259],[163,312]],
71:[[230,293],[168,281],[164,333]],
72:[[236,327],[176,304],[168,362]],
73:[[247,377],[183,348],[177,409]],
74:[[260,439],[194,413],[189,476]],
75:[[266,468],[200,438],[190,497]],
76:[[267,470],[199,476],[217,520]],
77:[[262,460],[195,481],[220,520]],
78:[[258,452],[190,478],[217,513]],
79:[[256,440],[186,466],[212,500]],
80:[[252,430],[183,456],[209,489]],
81:[[250,426],[183,453],[210,489]],
82:[[249,423],[183,452],[209,486]],
83:[[249,420],[185,451],[212,482]],
84:[[244,408],[181,441],[208,472]],
85:[[243,392],[180,424],[208,456]],
86:[[238,341],[176,371],[204,406]],
87:[[235,299],[175,329],[200,363]],
88:[[231,273],[172,306],[197,341]],
89:[[229,258],[170,290],[194,328]],
90:[[228,244],[167,274],[191,312]],
91:[[229,246],[165,275],[189,316]],
92:[[230,262],[162,273],[181,316]],
93:[[230,278],[161,284],[162,329]],
94:[[235,316],[169,305],[163,354]],
95:[[243,358],[177,341],[172,389]],
96:[[251,411],[185,391],[181,440]],
97:[[249,438],[188,456],[209,489]],
98:[[249,445],[182,467],[210,497]],
99:[[249,445],[182,468],[211,498]],
100:[[248,446],[181,470],[210,500]],
101:[[248,440],[182,466],[210,496]],
}
DCTR=np.array([[251,446],[194,426],[184,466]],float)
LOWERED=set(range(63,70))|set(range(76,93))|set(range(97,102))
forward=module('followup_forward_side','core-followup-side-forward.py')
lowered=module('followup_lowered_side','core-followup-side-lowered.py')

def donor():
 im=Image.open(A/'source/generated-frame60.png').convert('RGBA').resize((512,768),Image.Resampling.LANCZOS)
 alpha=Image.new('L',(512*4,768*4));ImageDraw.Draw(alpha).polygon([(x*4,y*4) for x,y in TRACE],fill=255)
 a=np.array(alpha.resize((512,768),Image.Resampling.LANCZOS));rgb=np.array(im)
 # Trace is exclusively painted fabric. Reject generator background/glow and
 # keep a soft blend only inside the existing cream torso at the lower root.
 root=np.clip((YY-487)/10,0,1)
 a=np.rint(a*np.clip((524-YY)/16,0,1)*((1-root)+root*np.clip((252-XX)/10,0,1))).astype('uint8')
 a=np.minimum(a,rgb[:,:,3]);rgb[:,:,3]=a;rgb[a==0]=0
 Image.fromarray(rgb).save(A/'source/sleeve-root-cloth.png')
 return rgb

def build():
 for p in [A,O/'review',O/'assets']:p.mkdir(parents=True,exist_ok=True)
 ctx=load_context('female',registration_path=ROOT/'artwork/kling-side-expansion/templates/female.registration.json')
 base_path=ROOT/'docs/kling-side-expansion/assets/female-blouse.garment.zip'
 manifest,_,_,_,pairs=bank.read_bank(base_path)
 _,_,_,_,bottom=bank.read_bank(ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')
 paint=donor();after_pairs={fid:(p.copy(),o.copy()) for fid,(p,o) in pairs.items()};records=[]
 for fid,ctr in CONTROLS.items():
  source=ctx.frames[fid];before=core.compose(source,pairs[fid]);target=np.array(ctr,float)
  protect=core.effective_protection(ctx,fid,manifest)
  if fid<56:
   after,detail=forward.fit(ctx,fid,before,manifest)
  elif fid in LOWERED:
   after,detail=lowered.fit(ctx,fid,before,manifest)
  else:
   patch=sleeves.sample(paint,target,DCTR)
   protect=core.effective_protection(ctx,fid,manifest);m=ctx.masks(fid)
   cap=target[0];cuff=(target[1]+target[2])/2;direction=(cuff-cap)/np.linalg.norm(cuff-cap)
   along=(XX-cuff[0])*direction[0]+(YY-cuff[1])*direction[1]
   rgb=source[:,:,:3].astype(float);warm=(rgb[:,:,0]>rgb[:,:,1]+30)&(rgb[:,:,1]>rgb[:,:,2]+15)&(rgb[:,:,0]>90)&(source[:,:,3]>0)
   p=ctx.registered[fid]['points'];waist=max(p['waistLeft']['y'],p['waistRight']['y'])
   roi=(XX<cap[0]+12)&(XX>min(target[:,0])-60)&(YY>min(target[:,1])-30)&(YY<waist+8)
   old=np.any(before!=source,axis=2)
   restore=roi&old&((source[:,:,3]<128)|(warm&(along>4)))&~protect&~m['bottom']&~m['shoes']
   after=before.copy();after[restore]=source[restore]
   patch[protect|m['bottom']|m['shoes']]=0
   patch[ndi.distance_transform_edt(source[:,:,3]<128)>10]=0
   debug=Path('/tmp/core-followup-side-fit');debug.mkdir(exist_ok=True)
   Image.fromarray(patch).save(debug/f'{fid}-patch.png')
   Image.fromarray(restore.astype('uint8')*255).save(debug/f'{fid}-restore.png')
   after=sleeves.composite_over(after,patch)
   after[protect]=before[protect]
   detail={'donor':'artwork/core-look-followup/side/source/generated-frame60.png','sleeveControls':target.tolist(),'restoredSourcePixels':int(restore.sum()),'sourceSilhouetteAllowance':10}
  target=np.array(detail['sleeveControls']);cap=target[0];p=ctx.registered[fid]['points'];waist=max(p['waistLeft']['y'],p['waistRight']['y'])
  pair,delta=core.revised_pair(source,pairs[fid],after);after_pairs[fid]=pair
  assert not (delta&protect).any()
  base=core.compose(source,bottom[fid]);base[pairs[fid][1]]=pairs[fid][0][pairs[fid][1]]
  final=core.compose(source,bottom[fid]);final[pair[1]]=pair[0][pair[1]]
  for name,im in [('before',base),('candidate',final),('source',source)]:Image.fromarray(im).save(O/'review'/f'{name}-{fid}.png')
  ys,xs=np.where(delta);records.append({'frameId':fid,'sourceFrame':ctx.registered[fid]['sourceFrame'],'targetControls':target.tolist(),'changedPixels':int(delta.sum()),**detail,'bounds':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],'protectedChangedPixels':int((delta&protect).sum()),'sourceRgbaSha256':sha(source.tobytes())})
  # Native before/after detail with source alongside.
  x0=max(100,int(min(target[:,0]))-25);x1=min(330,int(cap[0])+45);y0=max(0,int(min(target[:,1]))-25);y1=min(768,int(waist)+8)
  w,h=x1-x0,y1-y0;b=Image.new('RGB',(w*3,h+22),'#eee9de');d=ImageDraw.Draw(b)
  for col,(name,im) in enumerate([('SOURCE',source),('BEFORE',base),('CANDIDATE',final)]):
   q=Image.fromarray(im).crop((x0,y0,x1,y1));b.paste(q,(col*w,22),q);d.text((col*w+3,5),f'{fid} {name}',fill='black')
  b.save(O/'review'/f'native-{fid}.png')
 candidate=copy.deepcopy(manifest);candidate['id']='core-side-female-sleeve-root-v2';candidate['name']='Core daily female · painted sleeve root';candidate['provenance']+=' Three independently generated cloth-only sleeve donors for forward, raised and lowered source arm poses, local pose fitting in recorded frames; all generated anatomy discarded, original sources, shared registrations, head/hand protection and frame timing retained. scripts/core-followup-side-fit.py and artwork/core-look-followup/side/fit-controls.json.'
 out=O/'assets/female-sleeve-root.garment.zip';core.write_bank(ctx,candidate,after_pairs,pairs,out)
 recipe={'format':'gathria-core-side-female-sleeve-root','version':1,'status':'visual-review-candidate','id':candidate['id'],'name':candidate['name'],'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'baseline':str(base_path.relative_to(ROOT)),'baselineSha256':sha(base_path.read_bytes()),'donor':'artwork/core-look-followup/side/source/generated-frame60.png','donorSha256':sha((A/'source/generated-frame60.png').read_bytes()),'clothTrace':TRACE,'donorControls':DCTR.tolist(),'frames':{str(r['frameId']):{'controls':r['targetControls'],'method':'forward' if r['frameId']<56 else 'lowered' if r['frameId'] in LOWERED else 'raised'} for r in records},'candidate':str(out.relative_to(ROOT)),'candidateSha256':sha(out.read_bytes()),'records':records,'unchangedFrames':len(pairs)-len(CONTROLS),'headAndHandsExact':True,'sharedRegistrationAndSourceUnchanged':True,'animations':ctx.animations,'donors':[{'path':str((A/f'source/generated-frame{f}.png').relative_to(ROOT)),'sha256':sha((A/f'source/generated-frame{f}.png').read_bytes())} for f in [52,60,67]],'alphaRule':'Trace alpha intersects original donor alpha; transparent donor RGB is never promoted to opaque cloth.'}
 (A/'fit-controls.json').write_text(json.dumps(recipe,indent=2)+'\n')
 print(json.dumps({'candidate':str(out),'sha256':recipe['candidateSha256'],'frames':len(CONTROLS),'unchanged':recipe['unchangedFrames']}))
if __name__=='__main__':build()
