#!/usr/bin/env python3
"""Finish existing garment-side tones; no new head permissions or anatomy."""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json, argparse, zipfile
import numpy as np
from scipy import ndimage as nd
from PIL import Image,ImageDraw
from kling_wardrobe_common import load_source,protected_mask,sha,save_garment
R=Path(__file__).resolve().parents[1];A=R/'artwork/core-look-continuity/neckline';O=R/'docs/core-look-continuity/neckline';T=Path('/tmp/core-continuity-neckline/final')
for p in [A,O/'review',T]:p.mkdir(parents=True,exist_ok=True)
reader=SourceFileLoader('continuity_bank_finish',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
sb,manifest,_,src=load_source('female');rb=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();reg={f['frameId']:f for f in json.loads(rb)['frames']}
oldprofiles=json.loads((R/'artwork/wardrobe-finish/female/neckline-profiles-v2.json').read_text());old=next(p for p in oldprofiles['profiles']if p['id']=='female-neckline-cloth-v2');authored=json.loads((R/'artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json').read_text());permission={}
for p,key in [(old,'runs'),(authored,'authoredOcclusionRuns')]:
 for f in p['frames']:
  mask=permission.setdefault(f['frameId'],np.zeros((1056,704),bool))
  for r in f[key]:mask[r['y'],r['x0']:r['x1']+1]=True
YY,XX=np.indices((1056,704))

def runs(mask):
 rows=[]
 for y in np.flatnonzero(mask.any(1)):
  xs=np.flatnonzero(mask[y]);cuts=np.r_[0,np.flatnonzero(np.diff(xs)>1)+1,len(xs)]
  rows.extend({'y':int(y),'x0':int(xs[s]),'x1':int(xs[e-1])}for s,e in zip(cuts[:-1],cuts[1:]))
 return rows

def fit(fid,before,patch,own,look):
 source=src[fid];sr,sg,sb=np.moveaxis(source[:,:,:3].astype(float),2,0);p=before[:,:,:3].astype(float);lum=p.mean(2);ny=reg[fid]['points']['neck']['y']
 head=protected_mask({'protected':[r for r in reg[fid]['protected']if r['label']=='head']});hands=protected_mask({'protected':[r for r in reg[fid]['protected']if r['label']!='head']});permitted=permission.get(fid,np.zeros_like(own));allowed=~hands&(~head|permitted)
 # The same shoulder-only cloth exposure treatment on every native pose avoids
 # changing costume shading when jumping starts or returns to running.
 bands=[(310,ny-80,360,ny+75),(413,ny-65,455,ny+85)]
 field=np.zeros(own.shape,float)
 for l,t,r,b in bands:
  field=np.maximum(field,np.clip(np.minimum.reduce([XX-l,r-XX,YY-t,b-YY])/8,0,1))
 neutral=np.clip((35-(sr-sg))/12,0,1)*np.clip((52-(sr-sb))/16,0,1)
 source_ink=np.clip((sr-65)/55,0,1)
 strength=field*neutral*source_ink*own*(source[:,:,3]==255)*allowed
 after=before.copy();newown=own.copy();added=np.zeros(own.shape,bool);ring=np.zeros(own.shape,bool)
 # Coral already reads as coral. Do not brighten its entire costume for the
 # sake of creating another version; its candidate only repairs late cloth.
 if look=='wedding':
  target=np.array([248,245,232],float);v=np.clip((p-35)/(target-35),0,1)
  uplift=np.maximum(p,35+(target-35)*np.power(v,.32))
  after[:,:,:3]=np.rint(np.clip(p*(1-strength[:,:,None]*.96)+uplift*strength[:,:,None]*.96,0,255)).astype('uint8')
 if fid in [109,110,111]:
  roi=np.zeros(own.shape,bool);roi[int(ny)-35:int(ny)+85,325:445]=True
  eligible=roi&(source[:,:,3]==255)&(sr-sg<29)&(sr-sb<46)&(sr>95)&~hands
  added=np.zeros(own.shape,bool) # Keep warm mixed antialias edge untouched; never expand ownership.
  ring=eligible&own&(nd.distance_transform_edt(own)<=4)&(lum>95)&allowed
  if look=='day':ring&=(p[:,:,0]-p[:,:,1]<45)&(p[:,:,0]-p[:,:,2]<65)
  else:ring&=lum<190
  repair=added|ring
  if repair.any():
   corrected=reader.cloth_color(source,patch,own,repair);after[repair]=corrected[repair];newown|=added
 changed=np.any(after!=before,2)
 assert np.array_equal(newown,own);assert np.array_equal(after[:,:,3],before[:,:,3]);assert not(changed&~(own|added)).any();assert not(added&head).any();assert not(changed&hands).any();assert not(changed&head&~permitted).any()
 candidate=patch.copy();candidate[changed]=after[changed]
 record={'frameId':fid,'shoulderBands':bands,'changedPixels':int(changed.sum()),'changedRuns':runs(changed),'addedClothPixelsOutsideHead':int(added.sum()),'addedSourceClothRuns':runs(added),'existingOwnedClothPixelsChanged':int((changed&own).sum()),'headOutsideExistingPermissionExact':True,'allOriginalHandRegionsExact':True,'alphaUnchangedFromBaseline':True,'ownershipUnchangedFromBaseline':True,'ownershipSha256':sha(own.tobytes()),'sourceRgbaSha256':sha(source.tobytes()),'beforeRgbaSha256':sha(before.tobytes()),'afterRgbaSha256':sha(after.tobytes())}
 return after,candidate,newown,record

def board(look,images,group,ids):
 cols=6 if len(ids)>6 else len(ids);rows=(len(ids)+cols-1)//cols
 out=Image.new('RGB',(260*cols,220*rows*2),'#eee9df');d=ImageDraw.Draw(out)
 for i,fid in enumerate(ids):
  y=int(reg[fid]['points']['neck']['y']);box=(260,y-45,520,y+155)
  for phase,img in enumerate(images[fid]):
   crop=Image.fromarray(img).crop(box);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop);x=(i%cols)*260;t=((i//cols)*2+phase)*220;out.paste(bg.convert('RGB'),(x,t+20));d.text((x+4,t+4),f'{look} {fid} '+('before'if phase==0 else'candidate'),fill='black')
 out.save(O/'review'/f'{look}-{group}-native.png')

ap=argparse.ArgumentParser();ap.add_argument('--package',action='store_true');ap.add_argument('--looks',nargs='+',choices=['day','wedding'],default=['wedding'],help='Accepted banks to package; other looks remain study-only.');args=ap.parse_args();items=[]
for look,name in [('day','coral'),('wedding','ivory')]:
 path=R/f'docs/core-look-followup/neckline/assets/core-{name}-raised-collar-v1.zip';meta,bank=reader.read_bank(path.read_bytes());images={};changed=[];candidate={}
 for fid,(patch,own)in bank.items():
  before=src[fid].copy();before[own]=patch[own];after,newpatch,newown,record=fit(fid,before,patch,own,look);candidate[fid]=(newpatch,newown);images[fid]=(before,after)
  if record['changedPixels']:changed.append(record)
  for phase,img in [('before',before),('after',after)]:Image.fromarray(img).save(T/f'{look}-{fid}-{phase}.png')
 board(look,images,'actions',[0,30,55,83,107,121]);board(look,images,'takeoff-neighbors',list(range(87,95)));board(look,images,'landing-neighbors',list(range(98,106)));board(look,images,'late-neighbors',list(range(107,114)))
 for fid in [0,88,90,102,109,111]:
  out=Image.new('RGB',(1408,1088),'#eee9df');d=ImageDraw.Draw(out)
  for col,img in enumerate(images[fid]):
   bg=Image.new('RGBA',(704,1056),'#eee9df');bg.alpha_composite(Image.fromarray(img));out.paste(bg.convert('RGB'),(col*704,32));d.text((col*704+8,8),f'{look} native{fid} '+('before'if col==0 else'candidate'),fill='black')
  out.save(O/'review'/f'{look}-{fid}-full-1x.png')
 item={'look':look,'baselinePath':str(path.relative_to(R)),'baselineSha256':sha(path.read_bytes()),'frames':changed,'changedFrameIds':[r['frameId']for r in changed],'unchangedFrames':len(bank)-len(changed)}
 if args.package and look in args.looks:
  gid=f'core-{name}-finished-collar-v2';out=O/'assets'/f'{gid}.zip'
  save_garment('female',gid,('Coral'if look=='day'else'Ivory')+' finished neckline','fullBody',rb,candidate,meta['provenance']+' Clothing-side continuity finish: ivory shoulder gray tones are balanced within already owned cloth using a fixed pose-registered recipe, retaining original folds and ink. Ownership masks are unchanged in every frame; all original warm mixed neckline edge pixels and hands remain exact. Existing female-core-collar-occlusion-v1 permissions and raised collar shape are unchanged. artwork/core-look-continuity/neckline/finish.json.',output=out,hand_reviews=meta.get('handProtectionReviews'))
  with zipfile.ZipFile(out)as z:files={n:z.read(n)for n in z.namelist()}
  packed=json.loads(files['manifest.json']);packed['version']=meta['version'];packed['necklinePermissionProfile']=meta['necklinePermissionProfile'];files['manifest.json']=(json.dumps(packed,separators=(',',':'))+'\n').encode()
  with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED)as z:
   for n,data in sorted(files.items()):info=zipfile.ZipInfo(n,(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,data)
  _,actual=reader.read_bank(out.read_bytes())
  for fid in candidate:assert np.array_equal(actual[fid][0],candidate[fid][0])and np.array_equal(actual[fid][1],candidate[fid][1])
  item['package']={'id':gid,'path':str(out.relative_to(R)),'sha256':sha(out.read_bytes()),'bytes':out.stat().st_size}
 items.append(item)
report={'format':'gathria-clothing-side-neckline-continuity','version':1,'status':'PACKAGED_CANDIDATE'if args.package else'STATIC_CANDIDATE','sourceSha256':sha(sb),'registrationSha256':sha(rb),'permissionProfileId':authored['id'],'permissionProfileSha256':sha((R/'artwork/core-look-followup/neckline/female-core-collar-occlusion-v1.json').read_bytes()),'newPermissionProfile':False,'newGeneratedAnatomy':False,'method':'Existing clothed pixels only receive a localized shoulder-tone finish. Current darker lineart and source lighting remain; this is a cloth color/contrast correction, not original-cloth extraction or new body paint. All ownership masks are unchanged. The initially proposed 54 warm antialiased neckline edge additions were rejected; no new coverage is shipped.','items':items}
(A/'finish.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps([(i['look'],len(i['frames']),sum(f['changedPixels']for f in i['frames']))for i in items]))
