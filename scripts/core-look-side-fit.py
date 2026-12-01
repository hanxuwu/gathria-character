#!/usr/bin/env python3
"""Build isolated, source-bound daily shirt candidates and reversible pixel proof.

Reuses existing hand-painted donor clothing. No new body, source registration,
frame ordering or duration is generated. The one hand review is item-local and
is independently recorded, not a change to shared source protection.
"""
from __future__ import annotations
import copy
import importlib.util
import io
import json
import zipfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from kling_side_authoring import ROOT, load_context, pack_garment, runtime_polygon_mask, sha

ART=ROOT/'artwork/core-look-release/side'
OUT=ROOT/'docs/core-look-release/side'
YY,XX=np.indices((768,512))

def module(name,filename):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/filename)
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result);return result

bank=module('core_side_bank','prepare-dual-looks-cloth.py')
cloth=module('core_side_cloth','prepare-kling-side-male-clothing.py')
sleeves=module('core_side_sleeves','polish-kling-side-female-sleeves.py')

def point(points,key):return np.array([points[key]['x'],points[key]['y']],float)

def effective_protection(ctx,fid,manifest):
    reviews={(r['frameId'],r['label']):r for r in manifest.get('handProtectionReviews',[])}
    mask=np.zeros((768,512),bool)
    for region in ctx.registered[fid]['protected']:
        mask|=runtime_polygon_mask(reviews.get((fid,region['label']),region)['polygon'])
    return mask&(ctx.frames[fid][:,:,3]>0)

def compose(source,pair):
    patch,owned=pair;result=source.copy();result[owned]=patch[owned];return result

def revised_pair(source,before_pair,after):
    before=compose(source,before_pair);delta=np.any(after!=before,axis=2)
    patch,owned=(a.copy() for a in before_pair)
    owned[delta]=np.any(after[delta]!=source[delta],axis=1)
    patch[delta]=0
    use=delta&owned;patch[use]=after[use]
    return (patch,owned),delta

def male_fit(ctx,fid,before,controls,recipe,manifest):
    source=ctx.frames[fid];m=ctx.masks(fid);p=ctx.registered[fid]['points']
    texture,_=cloth.donor_texture('near');region=cloth.polygon(cloth.TRACE['near'])
    donor=np.zeros((1536,1024,4),np.uint8);donor[region,:3]=np.rint(texture[region]).astype(np.uint8);donor[region,3]=255
    patch=sleeves.sample(donor,np.array(controls['sleeveControls'],float),np.array(recipe['donorControls'],float))
    protected=effective_protection(ctx,fid,manifest)
    patch[protected|m['bottom']|m['shoes']]=0
    # A cloth-only two-pixel allowance follows the original body silhouette.
    patch[ndi.distance_transform_edt(source[:,:,3]<128)>2]=0
    neck=point(p,'neck');sh=neck+[-43,-26];el=point(p,'nearElbow')+[-10,-36]
    distance,phase,_=cloth.segment(sh,el)
    roi=(distance<55)&(phase>-.5)&(phase<1.3)&(XX<neck[0]-15)&~protected
    old_owned=np.any(before!=source,axis=2)
    restore=roi&old_owned&~m['top']&(phase>.75)
    after=before.copy();after[restore]=source[restore];after=sleeves.composite_over(after,patch)
    # The old donor extrapolation repeats its nearest outlined edge in the
    # axilla. Sample existing interior cotton for that local side seam only.
    wl,wr=point(p,'waistLeft'),point(p,'waistRight');waist=(wl+wr)/2
    wy=wl[1]+(XX-wl[0])*(wr[1]-wl[1])/max(1,wr[0]-wl[0]);extent=np.percentile((YY-wy)[m['top']],99.8)
    v=np.clip((YY-neck[1]+8)/np.maximum(45,wy+extent-neck[1]+8),0,1)
    center=neck[0]*(1-v)+waist[0]*v;width=max(70,wr[0]-wl[0])*(1.15-.15*v)
    u=(XX-center)/width;tsx=499*(1-v)+522*v+u*(175*(1-v)+180*v);tsy=787*(1-v)+1003*v
    weight=np.clip((460-tsx)/20,0,1)*np.clip((YY-neck[1]-8)/14,0,1)
    interior=cloth.sample('torso',np.maximum(tsx,474),tsy)
    seam=old_owned&~protected&(weight>0)&(ndi.distance_transform_edt(old_owned)>1)&(patch[:,:,3]==0)
    rgb=after[:,:,:3].astype(float)*(1-weight[:,:,None])+interior*weight[:,:,None]
    after[seam,:3]=np.rint(rgb[seam]).astype(np.uint8)
    after[protected]=before[protected]
    return after,{'target':controls['sleeveControls'],'localSourceRestoration':int(restore.sum())}

def female_fit(ctx,fid,before,controls,recipe,manifest):
    source=ctx.frames[fid];m=ctx.masks(fid);seg=ctx.source_visible_segments(fid)['masks']
    p=ctx.registered[fid]['points'];sh,el=point(p,'nearShoulder'),point(p,'nearElbow')
    cap,cuff=np.array(controls['cap'],float),np.array(controls['cuffCenter'],float)
    direction=cuff-cap;direction/=np.linalg.norm(direction)
    half=np.array([-direction[1],direction[0]])*controls['halfCuffWidth']
    target=np.array([cap,cuff+half,cuff-half])
    donor=np.array(Image.open(ROOT/recipe['donor']).convert('RGBA'))
    patch=sleeves.sample(donor,target,np.array(recipe['donorControls'],float))
    roi=(XX<sh[0]+26)&(XX>min(sh[0],el[0])-65)&(YY>min(sh[1],el[1])-60)&(YY<point(p,'waistLeft')[1]+10)
    rgb=source[:,:,:3].astype(float)
    warm=(rgb[:,:,0]>rgb[:,:,1]+30)&(rgb[:,:,1]>rgb[:,:,2]+15)&(rgb[:,:,0]>90)&(source[:,:,3]>0)
    near=seg['nearUpperArm']|seg['nearForearm']
    skin=ndi.binary_dilation(warm&ndi.binary_dilation(near,iterations=4),iterations=1)
    restore=roi&((source[:,:,3]<128)|skin)&~m['bottom']&~m['shoes']&np.any(before!=source,axis=2)
    protected=effective_protection(ctx,fid,manifest)
    restore&=~protected
    base=before.copy();base[restore]=source[restore]
    patch[protected]=0
    # The accepted donor has a round puff. Retain a narrow natural cloth
    # allowance around the source arm; do not create a hanging torso flap.
    patch[ndi.distance_transform_edt(source[:,:,3]<128)>9]=0
    after=sleeves.composite_over(base,patch)
    after[ctx.protected_mask(fid)]=before[ctx.protected_mask(fid)]
    return after,{'target':target.tolist(),'localSourceRestoration':int(restore.sum())}

def png(array,path):
    path.parent.mkdir(parents=True,exist_ok=True);Image.fromarray(array).save(path,optimize=True)
    return {'path':str(path.relative_to(ROOT)),'sha256':sha(path.read_bytes())}

def freeze_proof(ctx,identity,fid,before_pair,after_pair,manifest,detail):
    source=ctx.frames[fid];before=compose(source,before_pair);after=compose(source,after_pair)
    changed=np.any(before!=after,axis=2)
    ys,xs=np.where(changed);bounds=[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)]
    x0,y0,x1,y1=bounds;folder=OUT/'proof'/identity/f'{fid:03d}'
    evidence={}
    for label,array in [('before-patch',before_pair[0]),('after-patch',after_pair[0]),('before-ownership',before_pair[1].astype(np.uint8)*255),('after-ownership',after_pair[1].astype(np.uint8)*255),('source',source)]:
        evidence[label]=png(array[y0:y1,x0:x1],folder/f'{label}.png')
    protected=effective_protection(ctx,fid,manifest)
    head=ctx.protected_mask(fid,'head')
    assert not (changed&head).any()
    assert not (changed&protected).any()
    entry={'frameId':fid,'sourceFrame':ctx.registered[fid]['sourceFrame'],'sourceRgbaSha256':sha(source.tobytes()),'bounds':bounds,'changedPixels':int(changed.sum()),'protectedChangedPixels':0,'headChangedPixels':0,'sourceTimingChanged':False,'addedOwnershipPixels':int((after_pair[1]&~before_pair[1]).sum()),'releasedOwnershipPixels':int((before_pair[1]&~after_pair[1]).sum()),'proof':evidence,**detail}
    # All pixel proof is native; integer 2x enlargements are additional review.
    for scale in (1,2):
        crop=(max(0,x0-16),max(0,y0-16),min(512,x1+16),min(768,y1+16))
        w,h=crop[2]-crop[0],crop[3]-crop[1];board=Image.new('RGB',(w*3*scale,h*scale+24),'#eee8dd');draw=ImageDraw.Draw(board)
        for col,(label,a) in enumerate([('source',source),('before',before),('candidate',after)]):
            im=Image.fromarray(a).crop(crop).resize((w*scale,h*scale),Image.Resampling.NEAREST);board.paste(im,(col*w*scale,24),im);draw.text((col*w*scale+3,5),f'{label} / {fid}',fill='black')
        board.save(OUT/'review'/f'{identity}-{fid:03d}-native-{scale}x.png')
    return entry

def hand_proof(ctx,manifest,recipe):
    rows=[]
    baseline_manifest=bank.read_bank(ROOT/recipe['baseline'])[0]
    previous_reviews={(r['frameId'],r['label']):r for r in baseline_manifest.get('handProtectionReviews',[])}
    for review in recipe.get('handProtectionReviews',[]):
        fid,label=review['frameId'],review['label'];source=ctx.frames[fid]
        original=next(r for r in ctx.registered[fid]['protected'] if r['label']==label)
        old=runtime_polygon_mask(original['polygon']);new=runtime_polygon_mask(review['polygon'])
        assert new.any() and not (new&~old).any()
        previous=runtime_polygon_mask(previous_reviews.get((fid,label),original)['polygon'])
        assert not (new&~previous).any()
        released=old&~new&(source[:,:,3]>0)
        overlay=source.copy();overlay[released,:3]=np.rint(overlay[released,:3]*.35+np.array([0,220,240])*.65).astype(np.uint8)
        outline=Image.fromarray(overlay);draw=ImageDraw.Draw(outline)
        draw.line([(p['x'],p['y']) for p in original['polygon']]+[(original['polygon'][0]['x'],original['polygon'][0]['y'])],fill=(255,0,80,255),width=1)
        draw.line([(p['x'],p['y']) for p in review['polygon']]+[(review['polygon'][0]['x'],review['polygon'][0]['y'])],fill=(0,90,255,255),width=1)
        png(np.array(outline),OUT/'review'/f'male-{fid:03d}-hand-review.png')
        rows.append({'frameId':fid,'label':label,'sourceRgbaSha256':sha(source.tobytes()),'originalPolygon':original['polygon'],'previousItemPolygon':previous_reviews.get((fid,label),original)['polygon'],'candidatePolygon':review['polygon'],'releasedSharedMaskPixels':int(released.sum()),'newlyReleasedFromPreviousItemPixels':int((previous&~new&(source[:,:,3]>0)).sum()),'reviewIsOriginalAndPreviousItemSubset':True,'oldMask':png(old.astype(np.uint8)*255,OUT/'proof'/'male'/f'{fid:03d}'/'original-hand-mask.png'),'previousItemMask':png(previous.astype(np.uint8)*255,OUT/'proof'/'male'/f'{fid:03d}'/'previous-item-hand-mask.png'),'newMask':png(new.astype(np.uint8)*255,OUT/'proof'/'male'/f'{fid:03d}'/'candidate-hand-mask.png')})
    return rows

def write_bank(ctx,manifest,pairs,before_pairs,output):
    pack_ctx=copy.copy(ctx)
    pack_ctx.protected_mask=lambda fid,label=None:effective_protection(ctx,fid,manifest)&~before_pairs[fid][1]
    pack_garment(pack_ctx,manifest['id'],manifest['name'],'top',{f:p for f,(p,_) in pairs.items()},output,manifest['provenance'],ownership={f:o for f,(_,o) in pairs.items()},painting_mode='patch')
    packed,files,_,_,roundtrip=bank.read_bank(output)
    final=copy.deepcopy(manifest)
    for key in ('pages','frames'):final[key]=packed[key]
    files['manifest.json']=(json.dumps(final,ensure_ascii=False,separators=(',',':'))+'\n').encode()
    with zipfile.ZipFile(output,'w',compression=zipfile.ZIP_DEFLATED) as archive:
        for name,data in sorted(files.items()):
            info=zipfile.ZipInfo(name,(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;archive.writestr(info,data)
    _,_,_,_,roundtrip=bank.read_bank(output)
    assert all(np.array_equal(p,roundtrip[f][0]) and np.array_equal(o,roundtrip[f][1]) for f,(p,o) in pairs.items())
    return final

def reviews(ctx,identity,before_pairs,after_pairs):
    lower='trousers' if identity=='male' else 'skirt'
    bottom=bank.read_bank(ROOT/f'docs/kling-side-expansion/assets/{identity}-{lower}.garment.zip')[4]
    # Neighbor contact sheets use unchanged frames on both sides as evidence.
    ids=[70,71,72,73,74] if identity=='male' else [58,59,60,61,62,63,64,65,66]
    board=Image.new('RGB',(300*len(ids),440*2),'#eee8dd');draw=ImageDraw.Draw(board)
    for row,pairs in enumerate([before_pairs,after_pairs]):
        for col,fid in enumerate(ids):
            source=ctx.frames[fid];result=compose(source,bottom[fid]);p,o=pairs[fid];result[o]=p[o]
            neck=ctx.registered[fid]['points']['neck'];y=int(neck['y'])-55
            crop=Image.fromarray(result).crop((105,y,405,y+210)).resize((300,210),Image.Resampling.NEAREST)
            board.paste(crop,(col*300,row*440+30),crop);draw.text((col*300+6,row*440+10),f'{identity} {fid} '+('before' if row==0 else 'candidate'),fill='black')
            # Native whole character, 1:1, clipped only by fixed review crop.
            body=Image.fromarray(result).crop((105,max(0,y-210),405,min(768,y+210)))
            body.thumbnail((150,195));board.paste(body,(col*300+70,row*440+240),body)
    board.save(OUT/'review'/f'{identity}-neighbors.png')

def main():
    recipe=json.loads((ART/'fit-controls.json').read_text());report={'format':'gathria-core-side-clothing-review','version':1,'sourceAndSharedRegistrationUnchanged':True,'timingAndFrameOrderUnchanged':True,'status':'local-candidates-not-global-art-acceptance','items':[]}
    for identity in ['male','female']:
        r=recipe[identity];ctx=load_context(identity,registration_path=ROOT/f'artwork/kling-side-expansion/templates/{identity}.registration.json')
        assert ctx.source_sha256==r['sourceSha256'] and ctx.registration_sha256==r['registrationSha256']
        assert sha((ROOT/r['baseline']).read_bytes())==r['baselineSha256'] and sha((ROOT/r['donor']).read_bytes())==r['donorSha256']
        manifest,_,_,_,before_pairs=bank.read_bank(ROOT/r['baseline'])
        candidate=copy.deepcopy(manifest);candidate['id']=r['id'];candidate['name']=r['name']
        oldreviews={(x['frameId'],x['label']):x for x in candidate.get('handProtectionReviews',[])}
        for x in r.get('handProtectionReviews',[]):oldreviews[(x['frameId'],x['label'])]=x
        candidate['handProtectionReviews']=[oldreviews[k] for k in sorted(oldreviews)]
        candidate['provenance']+=' Independent core daily candidate. Existing donor clothing refitted only in documented poses; original source, shared registration, unlisted pose pixels and clocks retained. Item-local upper-arm/hand distinction for male72 is explicitly reviewed. Reproduce scripts/core-look-side-fit.py; native evidence and remaining visual limits: docs/core-look-release/side/README.md.'
        pairs={f:(p.copy(),o.copy()) for f,(p,o) in before_pairs.items()};changed=[]
        for frame_id,controls in r['frames'].items():
            fid=int(frame_id);before=compose(ctx.frames[fid],before_pairs[fid])
            after,detail=(male_fit if identity=='male' else female_fit)(ctx,fid,before,controls,r,candidate)
            pairs[fid],_=revised_pair(ctx.frames[fid],before_pairs[fid],after)
            changed.append(freeze_proof(ctx,identity,fid,before_pairs[fid],pairs[fid],candidate,detail))
        output=OUT/'assets'/('male-shirt.garment.zip' if identity=='male' else 'female-blouse.garment.zip')
        final=write_bank(ctx,candidate,pairs,before_pairs,output)
        assert all(np.array_equal(p,pairs[f][0]) and np.array_equal(o,pairs[f][1]) for f,(p,o) in before_pairs.items() if str(f) not in r['frames'])
        hand=hand_proof(ctx,candidate,r);reviews(ctx,identity,before_pairs,pairs)
        row={'id':candidate['id'],'identity':identity,'path':str(output.relative_to(ROOT)),'sha256':sha(output.read_bytes()),'bytes':output.stat().st_size,'baselineSha256':r['baselineSha256'],'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'changedFrames':changed,'unchangedFrames':[f for f in pairs if str(f) not in r['frames']],'handProtectionReview':hand,'roundtripExact':True,'unacceptedPosesPreserved':r['notAccepted'],'manifestVersion':final['version']}
        report['items'].append(row);print(json.dumps({'identity':identity,'id':row['id'],'sha256':row['sha256'],'changedFrames':[x['frameId'] for x in changed]}),flush=True)
    (OUT/'repair-report.json').write_text(json.dumps(report,indent=2)+'\n')

if __name__=='__main__':main()
