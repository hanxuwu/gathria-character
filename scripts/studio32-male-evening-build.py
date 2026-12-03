#!/usr/bin/env python3
"""New generated cloth RGB fitted into the immutable reviewed male V5 bank.

Eight original garment-only designs. No runtime change, generated anatomy or ownership/alpha expansion. Frozen Atlas RGB fitting and affine sleeve continuation are imported read-only; full builds require matching approved prototypes.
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
spec=importlib.util.spec_from_file_location('studio32_evening_fitter',ROOT/'scripts/prepare-kling-warm-date-male.py')
fit=importlib.util.module_from_spec(spec);spec.loader.exec_module(fit)
from kling_male_limb_ownership import MaleLimbOwnership
from kling_wardrobe_common import load_source,protected_mask,sha
BASE=ROOT/'docs/kling-wardrobe/garments/male/teal-camp-shirt-v5.zip'
SOURCE=ROOT/'artwork/kling-studio-32/male-evening/source'
PREP=Path('/tmp/studio32-male-evening/prepared')
ASSETS=ROOT/'docs/kling-studio-32/assets/male-evening'
DOCS=ROOT/'docs/kling-studio-32/male-evening'
KEYS=(0,51,55,59,60,78,79,86,95,96,104,105,109,110)

AFFINE_HELPER=ROOT/'scripts/atelier24-male-day-build.py'
affine_spec=importlib.util.spec_from_file_location('studio32_frozen_affine_helper',AFFINE_HELPER)
affine_helper=importlib.util.module_from_spec(affine_spec);affine_spec.loader.exec_module(affine_helper)

class FabricDonor(fit.Donor):
 """Retain traced art; broaden only hidden-cloth padding folds.

 Tiny reflected tiles magnified folds into an unintended repeated diamond
 pattern. Scaling safe donor coordinates keeps their original fabric shading
 at a broad size without changing visible donor RGB or the frozen mask.
 """
 @lru_cache(maxsize=3)
 def texture(self,item,region):
  _,_,inside=super().texture(item,region)
  d=self.definitions[item];left,top,right,bottom=d['paddingTileBox'][region]
  scale=float(d.get('paddingTextureScale',{}).get(region,4))
  assert inside[top:bottom,left:right].all(),(item,region,'Unsafe scaled fabric tile')
  yy,xx=np.indices(inside.shape,dtype=np.float32)
  def reflected(values,start,stop):
   span=stop-start-1;phase=np.mod(values-start,span*2)
   return start+np.where(phase<=span,phase,span*2-phase)
  sx=reflected(left+(xx-left)/scale,left,right)
  sy=reflected(top+(yy-top)/scale,top,bottom)
  padding=np.stack([nd.map_coordinates(self.rgb[:,:,c],[sy,sx],order=1,mode='nearest')for c in range(3)],axis=2)
  padding=nd.gaussian_filter(padding,sigma=(.6,.6,0))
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
 parser=argparse.ArgumentParser();parser.add_argument('--run',required=True);parser.add_argument('--board',choices=['a','b'],required=True);parser.add_argument('--prototype',action='store_true');parser.add_argument('--item');parser.add_argument('--approved-run');parser.add_argument('--donor-review',action='store_true');args=parser.parse_args()
 definition_path=SOURCE/f'donors-{args.board}.json';donor=FabricDonor(definition_path)
 DOCS.mkdir(parents=True,exist_ok=True);PREP.mkdir(parents=True,exist_ok=True);ASSETS.mkdir(parents=True,exist_ok=True)
 if args.donor_review:donor_review(donor,PREP/f'board-{args.board}-donor-review.png');return
 if (PREP/args.run).exists():raise SystemExit('Preserve existing run; choose a fresh --run')
 fitter=fit.load_fitter();fitter.old.DESIGN=donor.path;fitter.old.DONORS=donor.definitions;fitter.old.polygon_mask=donor.polygon;fitter.old.sample=donor.sample
 affine_helper.install_unclamped_sleeve_rgb(fitter,donor)
 author=MaleLimbOwnership();source_bytes,_,_,source=load_source('male');baseline=fit.Bank(BASE)
 assert len(source)==len(baseline.frames)==88
 assert baseline.manifest['sourceSha256']==sha(source_bytes)
 assert baseline.manifest['registrationSha256']==sha(author.registration_bytes)
 selected=[args.item]if args.item else list(donor.definitions)
 generator_sha=sha(Path(__file__).read_bytes())
 helper_shas={relative(p):sha(p.read_bytes()) for p in [ROOT/'scripts/prepare-kling-warm-date-male.py',AFFINE_HELPER,ROOT/'scripts/prepare-kling-male-fit-polish.py',ROOT/'scripts/prepare-kling-male-tops.py',ROOT/'scripts/kling_male_limb_ownership.py',ROOT/'scripts/kling_wardrobe_common.py']}
 if not args.prototype and not args.approved_run:raise SystemExit('Full build requires the reviewed --approved-run')
 report={'version':1,'group':'male-evening','character':'male','prototype':args.prototype,'sourceSha256':sha(source_bytes),'registrationSha256':sha(author.registration_bytes),'sourceTemplate':relative(BASE),'baselineSha256':sha(BASE.read_bytes()),'donor':{'file':relative(donor.path),'sha256':sha(donor.path.read_bytes())},'definitionSha256':sha(definition_path.read_bytes()),'generatorSha256':generator_sha,'helperSha256':helper_shas,'items':[]}
 (PREP/args.run).mkdir(parents=True)
 (PREP/args.run/f'donors-{args.board}.json').write_bytes(definition_path.read_bytes())
 for gid in selected:
  d=donor.definitions[gid];out=PREP/args.run/gid;out.mkdir(parents=True,exist_ok=True)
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
  item={'id':gid,'name':d['name'],'cnName':d['cnName'],'sourceTemplate':relative(BASE),'baseSha256':sha(BASE.read_bytes()),'sourceSha256':report['sourceSha256'],'registrationSha256':report['registrationSha256'],'preset':{'id':d['presetId'],'name':'风格系列 · '+d['cnName'],'selection':{'top':gid,'bottom':d['bottom'],'fullBody':None,'shoes':d['shoes']}},'donor':report['donor'],'donorDefinitions':{'file':relative(definition_path),'sha256':sha(definition_path.read_bytes())},'review':'docs/kling-studio-32/male-evening/README.md','nativeFrames':len(ids),'checks':{'alphaExact':True,'ownershipExact':True,'headHandsSourceExact':True,'sourceMotionUntouched':True},'frames':audits,'authoring':{'driverFile':relative(Path(__file__)),'driverSha256':generator_sha,'helperSha256':helper_shas}}
  if not args.prototype:
   approved=json.loads((PREP/args.approved_run/gid/'audit.json').read_text())
   for key in ['id','sourceTemplate','baseSha256','sourceSha256','registrationSha256','preset','donor','donorDefinitions','authoring']:assert approved[key]==item[key],(gid,key,'Approved authoring input changed')
   current={f['frameId']:f for f in audits}
   assert len(approved['frames'])==len(KEYS)
   for frame in approved['frames']:assert current[frame['frameId']]==frame,(gid,frame['frameId'],'Approved prototype changed')
   for fid in KEYS:assert (out/f'native-{fid}.png').read_bytes()==(PREP/args.approved_run/gid/f'native-{fid}.png').read_bytes(),(gid,fid,'Approved PNG changed')
   target=ASSETS/f'{gid}.zip'
   provenance=f'New OpenAI generated clothing donor {relative(donor.path)} SHA256 {sha(donor.path.read_bytes())}; exact prompt and manual cloth-only traces {relative(definition_path)} SHA256 {sha(definition_path.read_bytes())}. Only generated cloth RGB is used; generated head, neck, skin, hands, shoes and background are discarded. Immutable teal-camp-shirt-v5 SHA256 {sha(BASE.read_bytes())} supplies every ownership/alpha/atlas/frame binding for all88 approved Kling source poses. Plain adjacent donor cloth completes hidden sampling. New pattern/panels/pockets/collar design on the reviewed short-sleeve cut, not a new silhouette or recolored body. No skeleton, source timing, anchors or runtime behavior changed. scripts/studio32-male-evening-build.py.'
   packaged=baseline.write(pages,target,gid,d['name'],provenance);item.update(file=relative(target),sha256=packaged['sha256'],bytes=packaged['bytes'])
  report['items'].append(item);write_json(out/'audit.json',item)
 assert sha(definition_path.read_bytes())==report['definitionSha256'],'Donor definitions changed during authoring'
 assert sha(donor.path.read_bytes())==report['donor']['sha256'],'Donor image changed during authoring'
 write_json(PREP/f'board-{args.board}-{ "prototype"if args.prototype else"release"}.json',report)
 if not args.prototype:
  write_json(DOCS/f'board-{args.board}-audit.json',report)
  all_items=[]
  for p in sorted(PREP.glob('board-*-release.json')):all_items.extend(json.loads(p.read_text())['items'])
  if len(all_items)==8:write_json(DOCS/'release.json',{'version':1,'group':'male-evening','character':'male','items':all_items})

if __name__=='__main__':main()
