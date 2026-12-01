#!/usr/bin/env python3
"""Independent lowered-arm cloth experiment; original anatomy is never sampled from AI."""
from __future__ import annotations
import importlib.util, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from kling_side_authoring import ROOT, load_context, sha

def module(name, filename):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/filename)
    result=importlib.util.module_from_spec(spec);spec.loader.exec_module(result);return result
core=module('lowered_core','core-look-side-fit.py')
YY,XX=np.indices((768,512))
ART=ROOT/'artwork/core-look-followup/side'
RECIPE=ART/'lowered-fit.json'
OUT=Path('/tmp/side-lowered')

def polygon(points):
    mask=Image.new('L',(512*4,768*4))
    ImageDraw.Draw(mask).polygon([(round(x*4),round(y*4)) for x,y in points],fill=255)
    return np.array(mask.resize((512,768),Image.Resampling.LANCZOS))

_cache=None
def data():
    global _cache
    if _cache is None:
        recipe=json.loads(RECIPE.read_text())
        assert sha((ROOT/recipe['donor']).read_bytes())==recipe['donorSha256']
        donor=np.array(Image.open(ROOT/recipe['donor']).convert('RGBA').resize((512,768),Image.Resampling.LANCZOS))
        sleeve=donor.copy();sleeve[:,:,3]=np.minimum(polygon(recipe['sleeveTrace']),donor[:,:,3]);sleeve[sleeve[:,:,3]==0]=0
        root=donor.copy();root[:,:,3]=np.minimum(polygon(recipe['rootClothTrace']),donor[:,:,3])
        root[root[:,:,3]==0]=0
        _cache=recipe,sleeve,root
    return _cache

def fit(ctx,fid,before,manifest):
    recipe,donor,root_donor=data()
    if str(fid) not in recipe['frames']:return before.copy(),{'unchanged':True}
    controls=recipe['frames'][str(fid)]
    target=np.array(controls['sleeveControls'],float)
    assert ctx.source_sha256==recipe['sourceSha256'] and ctx.registration_sha256==recipe['registrationSha256']
    source=ctx.frames[fid];protected=core.effective_protection(ctx,fid,manifest)
    masks=ctx.masks(fid);points=ctx.registered[fid]['points']
    waist=np.array([points['waistLeft']['x'],points['waistLeft']['y']])
    cap=target[0];cuff=(target[1]+target[2])/2
    roi=(XX>min(target[:,0])-65)&(XX<cap[0]+10)&(YY>min(target[:,1])-22)&(YY<waist[1]+2)
    rgb=source[:,:,:3].astype(float)
    warm=(rgb[:,:,0]>rgb[:,:,1]+25)&(rgb[:,:,1]>rgb[:,:,2]+12)&(rgb[:,:,0]>85)&(source[:,:,3]>0)
    segment=ctx.source_visible_segments(fid)['masks']
    near=ndi.binary_dilation(segment['nearUpperArm']|segment['nearForearm'],iterations=16)
    skin=ndi.binary_dilation(warm&near&roi,iterations=2)
    forearm=(polygon(controls['nearForearmPolygon'])>0)&ndi.binary_dilation(warm,iterations=2) if 'nearForearmPolygon' in controls else ndi.binary_dilation(warm&segment['nearForearm'],iterations=1)
    if 'nearForearmPolygon' in controls:skin|=forearm
    # Restore whole source arm portions, including their original outline; a
    # single half-plane must not cut triangular wedges out of a bent arm.
    restore=roi&(skin|(source[:,:,3]<128))&~protected&~masks['bottom']&~masks['shoes']&np.any(before!=source,axis=2)
    after=before.copy();after[restore]=source[restore]
    patch=core.sleeves.sample(donor,target,np.array(recipe['donorSleeveControls'],float))
    patch[protected|masks['bottom']|masks['shoes']]=0
    patch[ndi.distance_transform_edt(source[:,:,3]<128)>11]=0
    # The axilla fabric has its own torso-local map.  Its vertices do not
    # inherit cuff rotation, which caused the previous trailing triangle.
    left=target[2]+[-5,-1];top=cap+[7,36]
    end=np.array([min(max(left[0]+5,waist[0]+9),cap[0]-18),min(waist[1]-4,left[1]+47)])
    root_target=np.array([left,top,end])
    root=core.sleeves.sample(root_donor,root_target,np.array(recipe['rootDonorControls'],float))
    root_mask=polygon([left,top,[top[0],end[1]],end]).astype(float)/255
    inside=ndi.distance_transform_edt(root_mask>.5)
    # A fixed spatial blend joins the root to the existing cream torso.
    root_weight=np.minimum(inside/5,1)*np.clip((cap[0]+7-XX)/10,0,1)
    root[:,:,3]=np.rint(root[:,:,3]*root_weight).astype(np.uint8)
    edge=target[2]-target[1];normal=np.array([edge[1],-edge[0]])
    if np.dot(cap-cuff,normal)<0:normal=-normal
    behind=((XX-cuff[0])*normal[0]+(YY-cuff[1])*normal[1])>0
    root[(skin&~behind)|forearm|protected|masks['bottom']|masks['shoes']|(source[:,:,3]<128)]=0
    if 'nearForearmPolygon' in controls:patch[forearm]=0
    after=core.sleeves.composite_over(after,root)
    after=core.sleeves.composite_over(after,patch)
    after[protected]=before[protected]
    changed=np.any(after!=before,axis=2)
    assert not (changed&protected).any()
    assert not (changed&(masks['bottom']|masks['shoes'])).any()
    far_skin=warm&(segment['farUpperArm']|segment['farForearm'])
    assert not (changed&far_skin).any(), (fid, int((changed&far_skin).sum()), np.column_stack(np.where(changed&far_skin)).tolist()[:10])
    OUT.mkdir(parents=True,exist_ok=True)
    for label,arr in [('sleeve',patch),('root',root),('restore',restore.astype(np.uint8)*255)]:
        Image.fromarray(arr).save(OUT/f'{fid}-{label}.png')
    return after,{'sleeveControls':target.tolist(),'rootControls':root_target.tolist(),'restoredSourcePixels':int(restore.sum()),'protectedChangedPixels':0,'bottomAndShoesChangedPixels':0,'registeredVisibleFarArmSkinChangedPixels':0,'rootRightLimit':float(cap[0]+7),'changedPixels':int(changed.sum())}

def main():
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--frames',nargs='*',type=int,default=[63,67,68,76,81,97,101]);args=parser.parse_args()
    ctx=load_context('female',registration_path=ROOT/'artwork/kling-side-expansion/templates/female.registration.json')
    manifest,_,_,_,pairs=core.bank.read_bank(ROOT/'docs/kling-side-expansion/assets/female-blouse.garment.zip')
    bottom=core.bank.read_bank(ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')[4]
    rows=[]
    for fid in args.frames:
        source=ctx.frames[fid];before=core.compose(source,pairs[fid]);after,detail=fit(ctx,fid,before,manifest)
        pair,_=core.revised_pair(source,pairs[fid],after)
        base=core.compose(source,bottom[fid]);base[pairs[fid][1]]=pairs[fid][0][pairs[fid][1]]
        final=core.compose(source,bottom[fid]);final[pair[1]]=pair[0][pair[1]]
        for name,im in [('before',base),('candidate',final),('source',source)]:Image.fromarray(im).save(OUT/f'{fid}-{name}.png')
        target=np.array(detail['sleeveControls']);x0=125;x1=310;y0=int(target[:,1].min())-23;y1=min(768,int(ctx.registered[fid]['points']['waistLeft']['y'])+5)
        w,h=x1-x0,y1-y0;board=Image.new('RGB',(w*3,h+22),'#e9e5dd');d=ImageDraw.Draw(board)
        for col,(label,im) in enumerate([('source',source),('before',base),('candidate',final)]):
            crop=Image.fromarray(im).crop((x0,y0,x1,y1));board.paste(crop,(col*w,22),crop);d.text((col*w+3,4),f'{fid} {label}',fill='black')
        board.save(OUT/f'{fid}-native.png');rows.append({'frameId':fid,**detail})
    (OUT/'report.json').write_text(json.dumps(rows,indent=2)+'\n')
    print(json.dumps({'output':str(OUT),'frames':args.frames}))
if __name__=='__main__':main()
