#!/usr/bin/env python3
"""New generated cloth RGB fitted into the immutable reviewed male V5 bank.

No runtime change, no generated anatomy and no ownership/alpha expansion.
"""
from pathlib import Path
from copy import deepcopy
from functools import lru_cache
import argparse,hashlib,importlib.util,json,sys
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
spec=importlib.util.spec_from_file_location('studio32_warm_male',ROOT/'scripts/prepare-kling-warm-date-male.py')
fit=importlib.util.module_from_spec(spec);spec.loader.exec_module(fit)
from kling_male_limb_ownership import MaleLimbOwnership
from kling_wardrobe_common import load_source,protected_mask,sha
BASE=ROOT/'docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip'
SOURCE=ROOT/'artwork/kling-studio-32/male-day/source'
PREP=Path('/tmp/studio32-male-day/prepared')
ASSETS=ROOT/'docs/kling-studio-32/assets/male-day'
DOCS=ROOT/'docs/kling-studio-32/male-day'
KEYS=(0,51,55,59,60,78,79,86,95,96,104,105,107,110)

class FabricDonor(fit.Donor):
 @lru_cache(maxsize=3)
 def texture(self,item,region):
  texture,padding,inside=super().texture(item,region)
  bands=self.definitions[item].get('paddingTileBands',{}).get(region,[])
  if not bands:return texture,padding,inside
  padding=padding.copy();yy,xx=np.indices(inside.shape,dtype=np.float32)
  for band in bands:
   left,top,right,bottom=band['box']
   assert inside[top:bottom,left:right].all(),(item,region,'Unsafe band fabric tile')
   def reflected(values,start,stop):
    span=stop-start-1;phase=np.mod(values-start,span*2)
    return start+np.where(phase<=span,phase,span*2-phase)
   # Broad cloth shading, not a repeated miniature diamond pattern. These
   # coordinates only supply padding outside the traced donor; genuine cloth
   # pixels, garment ownership and source silhouette are retained exactly.
   scale=float(band.get('scale',4))
   sx=reflected(left+(xx-left)/scale,left,right)
   sy=reflected(top+(yy-top)/scale,top,bottom)
   tile=np.stack([nd.map_coordinates(self.rgb[:,:,c],[sy,sx],order=1,mode='nearest')for c in range(3)],axis=2)
   tile=nd.gaussian_filter(tile,sigma=(.6,.6,0))
   use=(yy>=band['startY'])&(yy<band.get('endY',self.rgb.shape[0]))
   blend=np.clip((yy-band['startY'])/max(1,band.get('blendRows',8)),0,1)
   padding[use]=padding[use]*(1-blend[use,None])+tile[use]*blend[use,None]
  texture=padding.copy();texture[inside]=self.rgb[inside]
  return texture,padding,inside

def relative(p):return str(Path(p).relative_to(ROOT))
def effective_registered_mask(guide,manifest):
 """Use only the baseline's already-reviewed hand borders, exactly as runtime."""
 effective=deepcopy(guide)
 for region in effective['protected']:
  review=next((r for r in manifest.get('handProtectionReviews',[]) if r['frameId']==guide['frameId'] and r['label']==region['label']),None)
  if review is not None:region['polygon']=deepcopy(review['polygon'])
 return protected_mask(effective)
def write_json(p,j):
 p.parent.mkdir(parents=True,exist_ok=True)
 temporary=p.with_suffix(p.suffix+'.tmp')
 temporary.write_text(json.dumps(j,indent=2,ensure_ascii=False)+'\n')
 temporary.replace(p)
def install_unclamped_sleeve_rgb(fitter,donor):
 """Continue the knit UV plane above the shoulder without changing any mask.

 The frozen fitter clamps its UV progress at the shoulder. On folded poses
 this repeats one donor row through the sleeve cap. Only explicitly opted-in
 new cloth uses an affine UV continuation; old/shared fitters stay untouched.
 """
 old_sleeve=fitter.old.sleeve
 def sleeve(gid,side,original,masks,points):
  mask,rgb,progress=old_sleeve(gid,side,original,masks,points)
  d=donor.definitions[gid]
  enabled=d.get('unclampedSleeveRgb')
  if not enabled or (isinstance(enabled,list) and side not in enabled):return mask,rgb,progress
  shoulder=fitter.old.point(points,side+'Shoulder');elbow=fitter.old.point(points,side+'Elbow')
  vector=elbow-shoulder;length=max(1.,float(np.linalg.norm(vector)));unit=vector/length
  dx,dy=fitter.XX-shoulder[0],fitter.YY-shoulder[1]
  raw=(dx*unit[0]+dy*unit[1])/(length*d['sleeveFraction'])
  transverse=(dx*(-unit[1])+dy*unit[0])/(40 if side=='near' else 30)
  start,end=np.asarray(d[side+'Chain'],dtype=float);delta=end-start;tangent=delta/np.linalg.norm(delta)
  widths=d[side+'Width'];width=np.interp(raw,[0,1],widths)
  sx=start[0]+delta[0]*raw-transverse*width*tangent[1]
  sy=start[1]+delta[1]*raw+transverse*width*tangent[0]
  return mask,donor.sample(gid,side,sx,sy),progress
 fitter.old.sleeve=sleeve
def donor_review(donor,out):
 rows=[]
 for gid,d in donor.definitions.items():
  im=Image.open(donor.path).convert('RGBA'); points=d['torso']+d['near']+d['far'];xs=[p[0]for p in points];ys=[p[1]for p in points]
  box=(min(xs)-10,min(ys)-10,max(xs)+10,max(ys)+10)
  previews=[]
  for kind in ['source','torso','near','far']:
   img=im.copy()
   if kind!='source':
    _,_,inside=donor.texture(gid,kind);a=np.asarray(img).copy();a[:,:,3]=np.where(inside,a[:,:,3],0);img=Image.fromarray(a)
   img=img.crop(box);bg=Image.new('RGBA',img.size,'#e9e4dd');bg.alpha_composite(img);bg=bg.convert('RGB');bg.thumbnail((340,340));previews.append(bg)
  row=Image.new('RGB',(1360,380),'#e9e4dd');draw=ImageDraw.Draw(row)
  for i,img in enumerate(previews):row.paste(img,(i*340,35));draw.text((i*340+4,8),gid+' '+['source','torso','near','far'][i],fill='black')
  rows.append(row)
 sheet=Image.new('RGB',(1360,len(rows)*380),'#e9e4dd')
 for i,row in enumerate(rows):sheet.paste(row,(0,i*380))
 sheet.save(out)

def main():
 global PREP
 parser=argparse.ArgumentParser();parser.add_argument('--run',default='v1');parser.add_argument('--board',choices=['a','b'],required=True);parser.add_argument('--prototype',action='store_true');parser.add_argument('--item');parser.add_argument('--donor-review',action='store_true');args=parser.parse_args()
 PREP=PREP/args.run
 definition_path=SOURCE/f'board-{args.board}-donors.json';donor=FabricDonor(definition_path)
 DOCS.mkdir(parents=True,exist_ok=True);PREP.mkdir(parents=True,exist_ok=True);ASSETS.mkdir(parents=True,exist_ok=True)
 if args.donor_review:donor_review(donor,DOCS/f'board-{args.board}-donor-review.png');return
 fitter=fit.load_fitter();fitter.old.DESIGN=donor.path;fitter.old.DONORS=donor.definitions;fitter.old.polygon_mask=donor.polygon;fitter.old.sample=donor.sample
 install_unclamped_sleeve_rgb(fitter,donor)
 author=MaleLimbOwnership();source_bytes,_,_,source=load_source('male');baseline=fit.Bank(BASE)
 assert len(source)==len(baseline.frames)==88
 assert baseline.manifest['sourceSha256']==sha(source_bytes)
 assert baseline.manifest['registrationSha256']==sha(author.registration_bytes)
 selected=[args.item]if args.item else list(donor.definitions)
 report={'version':1,'group':'male-day','character':'male','prototype':args.prototype,'sourceSha256':sha(source_bytes),'registrationSha256':sha(author.registration_bytes),'sourceTemplate':relative(BASE),'baselineSha256':sha(BASE.read_bytes()),'donor':{'file':relative(donor.path),'sha256':sha(donor.path.read_bytes())},'definitionSha256':sha(definition_path.read_bytes()),'generatorSha256':sha(Path(__file__).read_bytes()),'helperSha256':{relative(ROOT/'scripts/prepare-kling-warm-date-male.py'):sha((ROOT/'scripts/prepare-kling-warm-date-male.py').read_bytes()),relative(ROOT/'scripts/prepare-kling-male-fit-polish.py'):sha((ROOT/'scripts/prepare-kling-male-fit-polish.py').read_bytes())},'items':[]}
 for gid in selected:
  assert gid.startswith('studio32-') and gid.endswith('-v1')
  if not args.prototype:
   approved_report=json.loads((PREP/f'board-{args.board}-prototype.json').read_text())
   for field in ['sourceSha256','registrationSha256','baselineSha256','definitionSha256','generatorSha256','helperSha256','donor']:assert report[field]==approved_report[field],(gid,field,'Approved input changed')
   approved=next(i for i in approved_report['items']if i['id']==gid)
  d=donor.definitions[gid];out=PREP/('prototype'if args.prototype else'full')/gid;out.mkdir(parents=True,exist_ok=True)
  donor.texture.cache_clear();bottom=fit.Bank(ROOT/f'docs/kling-wardrobe/garments/male/{d["bottom"]}.zip');pages=[p.copy()for p in baseline.pages];images=[];audits=[]
  ids=[f for f in KEYS if f in source]if args.prototype else sorted(source)
  for fid in ids:
   original=source[fid];before,owned=baseline.frame(fid);semantic=author.semantic(fid);limbs=author.for_frame(fid,original)
   rgb,sampled,protected=fit.prepare_frame(fitter,donor,gid,original,author.guides[fid],semantic,limbs,author.points(fid))
   shared=owned&sampled;remainder=owned&~sampled;after=before.copy();after[shared,:3]=np.rint(np.clip(rgb[shared],0,255)).astype(np.uint8)
   if remainder.any():
    nearest=nd.distance_transform_edt(~shared,return_distances=False,return_indices=True);after[remainder,:3]=after[tuple(nearest)][remainder,:3]
   original_registered=protected_mask(author.guides[fid])
   registered=effective_registered_mask(author.guides[fid],baseline.manifest)
   assert not(owned&registered&(original[:,:,3]>0)).any(),(gid,fid)
   protected=registered|(protected&~owned)
   assert np.array_equal(after[:,:,3],before[:,:,3]);assert np.array_equal(after[~owned],before[~owned]);assert not after[~owned].any()
   composite=original.copy();composite[owned]=after[owned]
   assert np.array_equal(composite[~owned],original[~owned]);assert np.array_equal(composite[protected],original[protected]);assert np.array_equal(composite[:,:,3],original[:,:,3])
   baseline.put(pages,fid,after)
   audits.append({'frameId':fid,'changedOwnedRgbPixels':int(np.any(after!=before,axis=2).sum()),'completionPixels':int(remainder.sum()),'ownershipExact':True,'alphaExact':True,'protectedExact':True,'baselineOwnedPixelsInsideOriginalProtection':int((owned&original_registered&(original[:,:,3]>0)).sum()),'effectiveProtectionFromUnchangedBaselineReviews':True,'rgbaSha256':sha(after.tobytes()),'ownershipSha256':sha(owned.tobytes()),'clothingOnlyCompositeSha256':sha(composite.tobytes())})
   if fid in KEYS:
    pants,pants_owned=bottom.frame(fid);preview=original.copy();preview[pants_owned]=pants[pants_owned];preview[owned]=after[owned];im=Image.fromarray(preview);images.append((fid,im));im.save(out/f'native-{fid}.png')
   print(json.dumps({'item':gid,'frame':fid,'prototype':args.prototype}),flush=True)
  fit.make_contact(images,out/'contact.jpg',gid)
  item={'id':gid,'name':d['name'],'cnName':d['cnName'],'sourceTemplate':relative(BASE),'baseSha256':sha(BASE.read_bytes()),'preset':{'id':d['presetId'],'name':'风格系列 · '+d['cnName'],'selection':{'top':gid,'bottom':d['bottom'],'fullBody':None,'shoes':d['shoes']}},'donor':report['donor'],'definition':{'file':relative(definition_path),'sha256':sha(definition_path.read_bytes())},'review':'docs/kling-studio-32/male-day/README.md','nativeFrames':len(ids),'authoring':{'driverFile':relative(Path(__file__)),'driverSha256':report['generatorSha256'],'helperSha256':report['helperSha256']},'checks':{'alphaExact':True,'ownershipExact':True,'headHandsSourceExact':True,'sourceMotionUntouched':True},'frames':audits}
  if not args.prototype:
   actual={r['frameId']:r for r in audits}
   assert len(approved['frames'])==14 and len(audits)==88
   for row in approved['frames']:assert row==actual[row['frameId']],(gid,row['frameId'],'Approved pose changed')
   target=ASSETS/f'{gid}.zip'
   provenance=f'New OpenAI generated clothing donor {relative(donor.path)} SHA256 {sha(donor.path.read_bytes())}; exact prompt and manual cloth-only traces {relative(definition_path)} SHA256 {sha(definition_path.read_bytes())}. Only generated cloth RGB is used; generated head, neck, skin, hands, shoes and background are discarded. Immutable teal-camp-shirt-v5 SHA256 {sha(BASE.read_bytes())} supplies every ownership/alpha/atlas/frame binding for all88 approved Kling source poses. Plain adjacent donor cloth completes hidden sampling. New pattern/panels/pockets/collar design on the reviewed short-sleeve cut, not a new silhouette or recolored body. No skeleton, source timing, anchors or runtime behavior changed. scripts/studio32-male-day-build.py SHA256 '+report['generatorSha256']+'. Independent garment-only donor boards; no generated anatomy exists in these donors.'
   packaged=baseline.write(pages,target,gid,d['name'],provenance);item.update(file=relative(target),sha256=packaged['sha256'],bytes=packaged['bytes'])
  report['items'].append(item);write_json(out/'audit.json',item)
 assert sha(definition_path.read_bytes())==report['definitionSha256']
 assert sha(donor.path.read_bytes())==report['donor']['sha256']
 assert sha(Path(__file__).read_bytes())==report['generatorSha256']
 write_json(PREP/f'board-{args.board}-{ "prototype"if args.prototype else"release"}.json',report)
 if not args.prototype:
  all_items=[]
  for p in sorted(PREP.glob('board-*-release.json')):all_items.extend(json.loads(p.read_text())['items'])
  if len(all_items)==8:write_json(DOCS/'release.json',{'version':1,'group':'male-day','character':'male','items':all_items})

if __name__=='__main__':main()
