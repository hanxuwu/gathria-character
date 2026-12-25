#!/usr/bin/env python3
"""Use generated cloth only for a source-bound cuff candidate. Source pixels stay immutable."""
import argparse,importlib.util,io,json,zipfile
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from kling_wardrobe_common import ROOT,load_source,protected_mask,save_garment,sha
SPEC=importlib.util.spec_from_file_location('core_male_reader',ROOT/'scripts/prepare-kling-male-fit-polish.py');reader=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(reader)
ART=ROOT/'artwork/core-look-release/male';OUT=ROOT/'docs/core-look-release/male';TMP=Path('/tmp/core-look-male');TMP.mkdir(exist_ok=True)
BASE=ROOT/'docs/kling-wardrobe/garments/male/navy-suit-jacket-v6.zip';DONOR=ART/'painted-cuff-donor.png'
YY,XX=np.indices((1056,704),dtype=float)
def clip(poly,a,b,c):
 result=[]
 for i,q in enumerate(poly):
  p=poly[i-1];dp=a*p['x']+b*p['y']+c;dq=a*q['x']+b*q['y']+c
  if (dp>=0)!=(dq>=0):
   t=dp/(dp-dq);result.append({k:float(p[k]+t*(q[k]-p[k])) for k in ('x','y')})
  if dq>=0:result.append(dict(q))
 return result

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--pack',action='store_true');args=ap.parse_args()
 source_bytes,source_manifest,config,source=load_source('male');regbytes=(ROOT/'docs/kling-wardrobe/registration/male-full-outfits-v1.json').read_bytes();rows={r['frameId']:r for r in json.loads(regbytes)['frames']}
 with zipfile.ZipFile(BASE) as z:m=json.loads(z.read('manifest.json'))
 assert m['sourceSha256']==sha(source_bytes) and m['registrationSha256']==sha(regbytes)
 bank=reader.read_bank(BASE);donor=np.array(Image.open(DONOR).convert('RGBA'));dh,dw=donor.shape[:2];rgb=donor[:,:,:3].astype(float);r,g,b=rgb.transpose(2,0,1)
 records=[];reviews={(x['frameId'],x['label']):x for x in m.get('handProtectionReviews',[])}
 recipe=[{'frameId':89,'nearHand':{'ys':[652,660,676,696,716,730,738],'xs':[302,286,274,269,272,284,302],'sampleDx':0,'sampleDy':0,'domain':[175,620,340,742],'donorTrace':[[160,620],[298,620],[298,648],[280,663],[267,683],[265,710],[277,735],[228,745],[165,717]],'blendBand':26},'farHand':{'ys':[655,667,686,706,720,729],'xs':[582,570,563,564,575,586],'sampleDx':-17,'sampleDy':0,'domain':[493,630,584,738],'donorTrace':[[476,650],[539,645],[551,657],[541,675],[537,698],[541,718],[550,734],[514,740],[484,721]],'blendBand':22}}]
 for row in recipe:
  fid=row['frameId'];raw=source[fid];before,old_owned=bank[fid];patch=before.copy();owned=old_owned.copy();union=np.zeros(owned.shape,bool)
  for label in ['nearHand','farHand']:
   fit=row[label];ys=np.array(fit['ys'],float);xs=np.array(fit['xs'],float);original=next(x for x in rows[fid]['protected'] if x['label']==label);poly=original['polygon']
   poly=clip(poly,0,1,-ys[0])
   for y0,y1,x0,x1 in zip(ys[:-1],ys[1:],xs[:-1],xs[1:]):
    slope=(x1-x0)/(y1-y0);poly=clip(poly,1,-slope,-x0+slope*y0)
   review={'frameId':fid,'label':label,'polygon':poly,'reason':'Item-specific native crouch cuff contour. The old triangular region included proximal forearm. Retain the observed distal original fist; only local navy/ivory cloth uses the recorded generated donor. See artwork/core-look-release/male/cuff-recipe.json.'};reviews[(fid,label)]=review
   hand=protected_mask({'protected':[review]});oldhand=protected_mask({'protected':[original]});assert not(hand&~oldhand).any();assert hand.sum()>100
   protection=np.zeros(owned.shape,bool)
   for region in rows[fid]['protected']:protection|=protected_mask({'protected':[reviews.get((fid,region['label']),region)]})
   x0,y0,x1,y1=fit['domain'];domain=(XX>=x0)&(XX<x1)&(YY>=y0)&(YY<y1)&(raw[:,:,3]>0)&~protection
   # Existing clothing and manually inspected proximal forearm only. No background growth.
   # A two-pixel raster fringe on the proximal arm was omitted from both the
   # old garment and polygon. This bounded source-skin fringe is not the fist.
   fringe=np.zeros(owned.shape,bool)
   if fid==89 and label=='nearHand':
    rr,gg,bb=raw[:,:,:3].astype(int).transpose(2,0,1)
    fringe=(XX>=321)&(XX<325)&(YY>=625)&(YY<652)&(rr>100)&(rr-gg>18)&(rr-bb>30)
   domain &= old_owned|oldhand|fringe
   validim=Image.new('L',(dw,dh));ImageDraw.Draw(validim).polygon([(x*dw/704,y*dh/1056) for x,y in fit['donorTrace']],fill=255);valid=np.array(validim)>0
   warm=(r>70)&(r-g>18)&(r-b>28);valid &= ~warm&(donor[:,:,3]>128)
   assert valid.sum()>1000
   nearest=nd.distance_transform_edt(~valid,return_distances=False,return_indices=True);tex=rgb[tuple(nearest)]
   sx=(XX+fit['sampleDx'])*dw/704;sy=(YY+fit['sampleDy'])*dh/1056
   sampled=np.stack([nd.map_coordinates(tex[:,:,c],[sy,sx],order=1,mode='nearest') for c in range(3)],axis=2)
   edge=np.interp(YY,ys,xs);dist=edge-XX
   # The painted donor has a wider ivory cuff than neighboring source poses.
   # Keep a five-pixel ivory rim; outside it take only existing navy donor
   # fabric, retaining its painted folds instead of adding a flat color fill.
   navy=valid&(b>r*1.25)&(g>r*1.10)&(b>70)&(b<160)&(r<130)
   navy_nearest=nd.distance_transform_edt(~navy,return_distances=False,return_indices=True)
   navy_tex=rgb[tuple(navy_nearest)]
   navy_sample=np.stack([nd.map_coordinates(navy_tex[:,:,c],[sy,sx],order=1,mode='nearest') for c in range(3)],axis=2)
   ivory=np.clip((sampled.min(axis=2)-55)/70,0,1)
   cloth_mix=ivory*np.clip((dist-5)/2,0,1)
   sampled=sampled*(1-cloth_mix[:,:,None])+navy_sample*cloth_mix[:,:,None]
   weight=np.clip((70-dist)/fit['blendBand'],0,1)*np.clip((YY-y0)/12,0,1)*np.clip((y1-YY)/8,0,1)
   weight=np.where(old_owned,weight,1)
   color=sampled*weight[:,:,None]+patch[:,:,:3]*(1-weight[:,:,None])
   patch[domain,:3]=np.rint(color[domain]).clip(0,255).astype('uint8');patch[domain,3]=np.where(old_owned,before[:,:,3],raw[:,:,3])[domain];owned[domain]=True;union|=domain
  assert not(patch[~owned,3]>0).any();comp=raw.copy();comp[owned]=patch[owned];old=raw.copy();old[old_owned]=before[old_owned]
  assert np.array_equal(comp[:,:,3],old[:,:,3]);assert np.array_equal(comp[~union],old[~union])
  for region in rows[fid]['protected']:
   guard=protected_mask({'protected':[reviews.get((fid,region['label']),region)]});assert np.array_equal(comp[guard],raw[guard])
  bank[fid]=(patch,owned)
  Image.fromarray(old).save(TMP/f'wedding-before-{fid}.png');Image.fromarray(comp).save(TMP/f'wedding-after-{fid}.png')
  board=Image.new('RGBA',(1408,1090),'#eee9df');board.alpha_composite(Image.fromarray(old),(0,34));board.alpha_composite(Image.fromarray(comp),(704,34));d=ImageDraw.Draw(board);d.text((10,10),'Before / published V6',fill='#333333');d.text((714,10),'After / cloth-only cuff candidate',fill='#333333');board.save(OUT/f'wedding-cuff-{fid}-comparison.png')
  guards=[]
  for label in ['nearHand','farHand']:
   original=next(x for x in rows[fid]['protected'] if x['label']==label);oldmask=protected_mask({'protected':[original]});mask=protected_mask({'protected':[reviews[(fid,label)]]})
   guards.append({'label':label,'originalProtectedPixels':int(oldmask.sum()),'retainedProtectedPixels':int(mask.sum()),'releasedProximalForearmPixels':int((oldmask&~mask).sum()),'retainedPixelsExact':bool(np.array_equal(comp[mask],raw[mask])),'reviewIsSubsetOfOriginal':bool(not(mask&~oldmask).any())})
  records.append({'frameId':fid,'changedPixels':int(np.any(comp!=old,axis=2).sum()),'newClothPixels':int((owned&~old_owned).sum()),'sourceAndRegistrationExact':True,'silhouetteAlphaExact':True,'outsideLocalSleevesExact':True,'retainedFistsExact':True,'handReview':guards,'beforeRgbaSha256':sha(old.tobytes()),'afterRgbaSha256':sha(comp.tobytes())})
 out={'format':'gathria-core-male-cuff-repair','version':1,'sourceSha256':sha(source_bytes),'registrationSha256':sha(regbytes),'baselineSha256':sha(BASE.read_bytes()),'donorSha256':sha(DONOR.read_bytes()),'cuffFinish':{'ivoryRimNativePixels':5,'ivoryFeatherNativePixels':2,'outsideIvoryRim':'nearest painted navy donor fabric; no generated skin imported','proximalSkinFringe':{'frameId':89,'rect':[321,625,325,652],'warmSkinOnly':True,'note':'42 source pixels outside old polygon/garment; proximal upper arm, not fist'}},'poses':recipe,'records':records,'handProtectionReviews':list(reviews.values()),'artStatus':'candidate-inspection'}
 if args.pack:
  out['item']=save_garment('male','navy-core-cuff-v1','Navy crouch cuff candidate','top',regbytes,bank,f'Local cloth-only cuff repair over navy-suit-jacket-v6 {sha(BASE.read_bytes())}. Generated cloth donor {DONOR.relative_to(ROOT)} {sha(DONOR.read_bytes())}; all generated face/anatomy discarded. Existing source poses, source alpha, body/head/fists and registration retained. Exact scope and item-specific protection review: artwork/core-look-release/male/cuff-recipe.json.',output=OUT/'assets/navy-core-cuff-v1.zip',hand_reviews=list(reviews.values()))
 (ART/'cuff-recipe.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps({k:v for k,v in out.items() if k not in ['poses','handProtectionReviews']},indent=2))
if __name__=='__main__':main()
