#!/usr/bin/env python3
"""Fit the accepted short puff design through the complete source run cycle.
Existing source pixels supply anatomy. The cloth donors and old banks are read-only.
"""
import argparse,copy,importlib.util,json
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as ndi
from kling_side_authoring import ROOT,load_context,sha
A=ROOT/'artwork/core-look-continuity/side';O=ROOT/'docs/core-look-continuity/side'
def module(name,path):
 s=importlib.util.spec_from_file_location(name,ROOT/'scripts'/path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
core=module('continuous_core','core-look-side-fit.py')
forward=module('continuous_forward','core-followup-side-forward.py')
lowered=module('continuous_lowered','core-followup-side-lowered.py')
TARGETS={
34:[[246,420],[226,480],[267,469]],35:[[245,422],[226,482],[267,471]],36:[[245,427],[226,487],[267,476]],
37:[[246,436],[220,494],[267,482]],38:[[247,440],[211,501],[258,496]],
39:[[244,438],[195,494],[243,500]],40:[[240,435],[177,463],[203,497]],41:[[238,426],[168,454],[194,488]],
42:[[236,419],[159,444],[185,481]],43:[[236,415],[155,442],[182,478]],44:[[236,417],[154,445],[181,480]],
45:[[238,424],[157,452],[184,488]],46:[[238,431],[160,459],[187,495]],47:[[239,436],[167,464],[194,502]],
48:[[242,438],[182,470],[209,507]],49:[[246,433],[198,490],[244,494]],
50:[[246,427],[209,493],[260,486]],51:[[244,420],[223,481],[268,472]],
}
FORWARD={34,35,36,37,38,39,49,50,51}
YY,XX=np.indices((768,512))
NEAR34=[[237,420],[252,426],[265,439],[270,461],[288,463],[305,448],[346,448],[353,506],[286,519],[249,519],[230,510],[219,494],[212,477],[207,460],[209,443],[219,430]]
NEAR38=[[230,437],[252,445],[265,460],[265,480],[260,496],[282,506],[308,503],[338,510],[340,558],[276,564],[234,552],[207,540],[194,525],[190,502],[192,480],[197,464],[210,448]]
NEAR51=[[233,418],[251,425],[266,439],[270,465],[290,465],[311,456],[344,460],[350,515],[301,525],[274,522],[244,528],[221,517],[211,498],[205,477],[203,454],[209,435],[219,424]]
# Explicit native near-arm contours are evidence for front/back separation,
# not new registration/ownership permissions. Source-colored warm-skin hints
# alone incorrectly label shoulders and even the neck as the other arm.
NEAR={34:NEAR34,35:[[x,y+2] for x,y in NEAR34],36:[[x-1,y+8] for x,y in NEAR34],
37:[[x-5,y+16] for x,y in NEAR34],38:NEAR38,39:[[x-12,y] for x,y in NEAR38],49:[[x-7,y-6] for x,y in NEAR38],
50:[[x+3,y-10] for x,y in NEAR38],51:NEAR51}
def poly(points):
 im=Image.new('L',(512*4,768*4));ImageDraw.Draw(im).polygon([(x*4,y*4) for x,y in points],fill=255)
 return np.array(im.resize((512,768),Image.Resampling.LANCZOS))>127

def forward_fit(ctx,fid,before,manifest):
 recipe,paint=forward.data();target=np.array(recipe['frames'][str(fid)],float);cap=target[0];source=ctx.frames[fid]
 patch=core.sleeves.sample(paint,target,np.array(recipe['donorControls'],float))
 protected=core.effective_protection(ctx,fid,manifest);m=ctx.masks(fid)
 rgb=source[:,:,:3].astype(float);warm=(rgb[:,:,0]>rgb[:,:,1]+30)&(rgb[:,:,1]>rgb[:,:,2]+15)&(source[:,:,3]>0)
 near=poly(NEAR[fid]); nearAA=ndi.binary_dilation(near,iterations=2)
 roi=(XX>cap[0]-100)&(XX<cap[0]+120)&(YY>cap[1]-10)&(YY<max(target[1][1],target[2][1])+38)
 # Restore exact source skin/outline along the reviewed near arm only, never
 # the unrelated neckline, which the earlier broad warm-color ROI included.
 near_skin=ndi.binary_dilation(warm&near,iterations=2)&nearAA
 # Visible far-arm proof stays left of the explicit near silhouette and below
 # the shoulder. Old cream fragments there restore SOURCE, never generated skin.
 far=roi&(XX<cap[0]-10)&(YY>cap[1]+3)&~nearAA&ndi.binary_dilation(warm,iterations=1)&(source[:,:,3]>=128)&~protected&~m['bottom']&~m['shoes']
 restore=roi&np.any(before!=source,axis=2)&((source[:,:,3]<128)|near_skin|far)&~protected&~m['bottom']&~m['shoes']
 after=before.copy();after[restore]=source[restore]
 segments=ctx.source_visible_segments(fid)['masks']
 coarse_far=warm&(segments['farUpperArm']|segments['farForearm'])
 newly_exposed_far_hint=coarse_far&(source[:,:,3]>=128)&~np.any(before!=source,axis=2)
 patch[protected|m['bottom']|m['shoes']|far|(warm&~nearAA)|newly_exposed_far_hint]=0
 patch[ndi.distance_transform_edt(source[:,:,3]<128)>11]=0
 after=core.sleeves.composite_over(after,patch);after[protected]=before[protected]
 assert np.array_equal(after[far],source[far])
 assert np.array_equal(after[newly_exposed_far_hint],source[newly_exposed_far_hint])
 out=Path('/tmp/core-continuity-side-forward');out.mkdir(exist_ok=True)
 for label,im in [('patch',patch),('restore',restore.astype('uint8')*255),('far',far.astype('uint8')*255),('near',near.astype('uint8')*255)]:Image.fromarray(im).save(out/f'{fid}-{label}.png')
 overlay=source.copy();overlay[far,:3]=np.rint(overlay[far,:3]*.45+np.array([40,220,220])*.55).astype('uint8');overlay[restore&far,:3]=[30,255,90]
 Image.fromarray(overlay).save(O/'review'/f'far-source-restoration-{fid}.png')
 return after,{'donor':recipe['donor'],'donorSha256':recipe['donorSha256'],'sleeveControls':target.tolist(),'reviewedNearArmPolygon':NEAR[fid],'farRegionRestoredSourcePixels':int((restore&far).sum()),'actualFarRegionNewOcclusionPixels':0,'previouslyVisibleCoarseFarHintNewOcclusionPixels':0,'restoredSourcePixels':int(restore.sum()),'sourceSilhouetteAllowance':11}

def setup():
 A.mkdir(parents=True,exist_ok=True);(O/'review').mkdir(parents=True,exist_ok=True);(O/'assets').mkdir(parents=True,exist_ok=True)
 f=json.loads((ROOT/'artwork/core-look-followup/side/forward-fit.json').read_text());f['frames']={str(fid):TARGETS[fid] for fid in FORWARD}; f['purpose']='Same approved cloth donor, complete running-cycle continuity.'
 l=json.loads((ROOT/'artwork/core-look-followup/side/lowered-fit.json').read_text());l['frames']={str(fid):{'sleeveControls':TARGETS[fid]} for fid in TARGETS if fid not in FORWARD};l['frameScope']=sorted(l['frames'],key=int);l['excludedRaisedFrames']=[]
 (A/'forward-run-fit.json').write_text(json.dumps(f,indent=2)+'\n');(A/'lowered-run-fit.json').write_text(json.dumps(l,indent=2)+'\n')
 _,paint=forward.data();forward._cache=(f,paint)
 lowered.RECIPE=A/'lowered-run-fit.json';lowered.OUT=Path('/tmp/core-continuity-side-lowered');lowered._cache=None
 return f,l

def main():
 parser=argparse.ArgumentParser();parser.add_argument('--frames',nargs='*',type=int);parser.add_argument('--package',action='store_true');args=parser.parse_args()
 f,l=setup();ctx=load_context('female',registration_path=ROOT/'artwork/kling-side-expansion/templates/female.registration.json')
 baseline=ROOT/'docs/core-look-followup/side/assets/female-sleeve-root.garment.zip';manifest,_,_,_,pairs=core.bank.read_bank(baseline);bottom=core.bank.read_bank(ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')[4]
 after_pairs={fid:(p.copy(),o.copy()) for fid,(p,o) in pairs.items()};records=[]
 ids=args.frames or list(TARGETS)
 for fid in ids:
  source=ctx.frames[fid];before=core.compose(source,pairs[fid]);protect=core.effective_protection(ctx,fid,manifest)
  after,detail=forward_fit(ctx,fid,before,manifest) if fid in FORWARD else lowered.fit(ctx,fid,before,manifest)
  pair,delta=core.revised_pair(source,pairs[fid],after);after_pairs[fid]=pair
  assert not (delta&protect).any()
  m=ctx.masks(fid);assert not (delta&(m['bottom']|m['shoes'])).any()
  seg=ctx.source_visible_segments(fid)['masks'];rgb=source[:,:,:3].astype(float)
  warm=(rgb[:,:,0]>rgb[:,:,1]+25)&(rgb[:,:,1]>rgb[:,:,2]+12)&(rgb[:,:,0]>85)&(source[:,:,3]>0)
  far=warm&(seg['farUpperArm']|seg['farForearm']);far_changed=int((delta&far).sum())
  far_restored=int((delta&far&~np.any(after!=source,axis=2)).sum())
  far_nonsource=int((delta&far&np.any(after!=source,axis=2)).sum())
  if far_changed:print('COARSE FAR HINT',fid,far_changed,'restored',far_restored,'not-source',far_nonsource,flush=True)
  base=core.compose(source,bottom[fid]);base[pairs[fid][1]]=pairs[fid][0][pairs[fid][1]]
  final=core.compose(source,bottom[fid]);final[pair[1]]=pair[0][pair[1]]
  for label,im in [('source',source),('before',base),('candidate',final)]:Image.fromarray(im).save(O/'review'/f'{label}-{fid}.png')
  p=ctx.registered[fid]['points'];y=int(p['neck']['y'])-60;crop=(125,y,325,y+175);board=Image.new('RGB',(600,197),'#eee8dd');d=ImageDraw.Draw(board)
  for col,(label,im) in enumerate([('source',source),('before',base),('candidate',final)]):q=Image.fromarray(im).crop(crop);board.paste(q,(col*200,22),q);d.text((col*200+3,4),f'{fid} {label}',fill='black')
  board.save(O/'review'/f'native-{fid}.png')
  ys,xs=np.where(delta);records.append({'frameId':fid,'sourceFrame':ctx.registered[fid]['sourceFrame'],'changedPixels':int(delta.sum()),'bounds':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],'protectedChangedPixels':0,'bottomShoesChangedPixels':0,'coarseFarHintChangedPixels':far_changed,'coarseFarHintRestoredSourcePixels':far_restored,'coarseFarHintNotSourcePixels':far_nonsource,'sourceRgbaSha256':sha(source.tobytes()),'beforeRgbaSha256':sha(base.tobytes()),'afterRgbaSha256':sha(final.tobytes()),**detail})
 (A/'draft-records.json').write_text(json.dumps(records,indent=2)+'\n')
 for group in [ids[:9],ids[9:]]:
  if not group:continue
  b=Image.new('RGB',(180*len(group),390),'#eee8dd');d=ImageDraw.Draw(b)
  for col,fid in enumerate(group):
   y=int(ctx.registered[fid]['points']['neck']['y'])-60
   for row,label in enumerate(['before','candidate']):
    q=Image.open(O/'review'/f'{label}-{fid}.png').crop((130,y,310,y+170));b.paste(q,(col*180,row*195+22),q);d.text((col*180+4,row*195+4),f'{fid} {label}',fill='black')
  b.save(O/'review'/f'run-{group[0]}-{group[-1]}-native.png')
 if args.package:
  assert ids==list(TARGETS); assert all(r.get('actualFarRegionNewOcclusionPixels',r['coarseFarHintChangedPixels'])==0 for r in records)
  candidate=copy.deepcopy(manifest);candidate['id']='core-side-female-continuous-sleeve-v3';candidate['name']='Core daily female · continuous puff sleeve';candidate['provenance']+=' Short puff sleeve design carried through the complete18 native run poses, using the existing approved cloth-only donors. No generated anatomy; all52–101 jump poses and idle/walk source-bound garment pixels preserved. Exact controls and proof artwork/core-look-continuity/side/fit-controls.json.'
  out=O/'assets/female-continuous-sleeve.garment.zip';core.write_bank(ctx,candidate,after_pairs,pairs,out)
  recipe={'format':'gathria-core-side-continuous-sleeve','version':1,'status':'visual-review-candidate','id':candidate['id'],'name':candidate['name'],'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'baseline':str(baseline.relative_to(ROOT)),'baselineSha256':sha(baseline.read_bytes()),'candidate':str(out.relative_to(ROOT)),'candidateSha256':sha(out.read_bytes()),'frames':{str(r['frameId']):{'controls':r['sleeveControls'],'method':'forward' if r['frameId'] in FORWARD else 'lowered'} for r in records},'records':records,'unchangedFrames':len(pairs)-len(ids),'headAndHandsExact':True,'sharedRegistrationAndSourceUnchanged':True,'animations':ctx.animations,'donors':[{'path':r['donor'],'sha256':r['donorSha256']} for r in [f,l]]}
  recipe['fitScriptSha256']=sha(Path(__file__).read_bytes())
  (A/'fit-controls.json').write_text(json.dumps(recipe,indent=2)+'\n');print(json.dumps({'candidate':str(out),'sha256':recipe['candidateSha256'],'frames':len(ids),'unchanged':recipe['unchangedFrames']}),flush=True)
if __name__=='__main__':main()
