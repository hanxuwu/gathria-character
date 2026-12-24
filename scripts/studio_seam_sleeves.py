#!/usr/bin/env python3
"""Bounded right sleeve shortening using existing source skin and traced cloth."""
import argparse
import importlib.util
import json
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('studio_seam_base', ROOT/'scripts/build-studio32-side.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
RECIPE = ROOT/'artwork/kling-studio-seam-finish/sleeve-controls.json'
recipe = json.loads(RECIPE.read_text())
XX, YY = b.XX, b.YY
COORDS = np.stack([XX, YY, np.ones(XX.shape)], axis=-1)
KEYS = [64,65,67,69,71,73,75,78,81,84,87,89,90,91]


def initialize(context, reference_bank):
    global ctx, reference, interpolate
    ctx, reference = context, reference_bank
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    keys = sorted(map(int, recipe['controls']))
    offsets = [np.array(recipe['controls'][str(fid)],float)-b.point(ctx.registered[fid]['points'],'neck') for fid in keys]
    interpolate = PchipInterpolator(keys,np.array(offsets).reshape(len(keys),6),axis=0)


def donor_vertices(row):
    d = row['definition']
    cap, end = np.array(d['farChain'],float)
    axis = end-cap
    vertices = np.array(d['far'],float)
    projection = (vertices-cap)@axis/(axis@axis)
    distal = vertices[projection >= .6*projection.max()]
    cross = (distal-cap)@np.array([-axis[1],axis[0]])
    return np.array([cap,distal[np.argmin(cross)],distal[np.argmax(cross)]])


def repair(row, donor, fid, patch, own):
    empty = np.zeros(own.shape,bool)
    if fid not in recipe['frameScope']:
        return patch.copy(),own.copy(),empty,{'frameId':fid,'changedPixels':0}
    source = ctx.frames[fid]
    points = ctx.registered[fid]['points']
    neck = b.point(points,'neck')
    target = interpolate(fid).reshape(3,2)+neck
    cap,c0,c1 = target
    line = c1-c0
    normal = np.array([-line[1],line[0]])/np.linalg.norm(line)
    if (cap-(c0+c1)/2)@normal < 0: normal = -normal
    along = ((XX-c0[0])*line[0]+(YY-c0[1])*line[1])/(line@line)
    distance = (XX-c0[0])*normal[0]+(YY-c0[1])*normal[1]-1.5*np.sin(np.pi*np.clip(along,0,1))
    protected = b.reviewed_protection(ctx,fid,reference.manifest.get('handProtectionReviews',[]))
    raw_tank = ctx.masks(fid)['top']
    tank = raw_tank | nd.binary_fill_holes(nd.binary_closing(raw_tank,iterations=2))
    waist = (b.point(points,'waistLeft')+b.point(points,'waistRight'))/2
    roi = (XX>neck[0]+5)&(XX<target[:,0].max()+30)&(YY>target[:,1].min()-15)&(YY<min(waist[1]-10,target[:,1].max()+30))
    restore_roi = (XX>neck[0]+5)&(XX<target[:,0].max()+30)&(YY>target[:,1].min()-15)&(YY<min(waist[1]+25,target[:,1].max()+30))
    taper = recipe.get('endpointTaper', {})
    strength = float(taper.get('strengthByFrame', {}).get(str(fid), 1))
    outward = 0.0
    if strength < 1:
        # Approach the existing V4 silhouette at the two scope boundaries.
        # Move the cut itself instead of alpha-blending two sleeve contours.
        candidates = restore_roi & own & ~tank & ~protected & (distance < 0)
        if candidates.any():
            baseline_depth = float(np.quantile(-distance[candidates], taper['coverageQuantile']))
            outward = baseline_depth * (1-strength)
            target = target.copy()
            target[1:] -= normal * outward
            distance += outward
    distal = restore_roi & own & ~tank & ~protected & (distance<.5)
    scope = (roi & own & ~tank & ~protected) | distal
    # Feather into retained sleeve root rather than cutting its old texture at
    # the rectangular diagnostic ROI. Distal trimming restores original RGBA.
    edge = np.clip(nd.distance_transform_edt(scope)/3,0,1)
    coverage = np.clip(distance+.5,0,1)
    before = source.copy(); before[own] = patch[own]
    transform = np.linalg.solve(np.column_stack([target,np.ones(3)]),donor_vertices(row))
    uv = COORDS@transform
    color = donor.sample(row['id'],'far',uv[:,:,0],uv[:,:,1])*.94
    cloth = before.astype(float)
    texture = np.clip((18-distance)/12,0,1)*edge*scope*strength**2
    cloth[:,:,:3] = cloth[:,:,:3]*(1-texture[:,:,None])+color*texture[:,:,None]
    retention = 1-(1-coverage)*scope
    out = np.rint(cloth*retention[:,:,None]+source*(1-retention[:,:,None])).astype(np.uint8)
    out[~scope] = before[~scope]
    changed = np.any(out!=before,axis=2)&scope
    revised = patch.copy(); ownership = own.copy()
    restored = changed&(retention==0)
    ownership[restored] = False
    revised[changed] = out[changed]
    revised[restored] = 0
    assert not (own&~ownership&raw_tank).any()
    assert not np.any(revised[~scope]!=patch[~scope])
    assert np.array_equal(ownership[~scope],own[~scope])
    assert not revised[~ownership].any()
    metrics = {'frameId':fid,'changedPixels':int(changed.sum()),'releasedOwnership':int((own&~ownership).sum()),'addedOwnership':0,'protectedChangedPixels':0,'controls':target.tolist(),'scopePixels':int(scope.sum()),'endpointStrength':strength,'endpointOutwardPixels':outward}
    return revised,ownership,scope,metrics


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--items',nargs='*',default=['studio32-chalk-sailor-v1','studio32-cocoa-leather-v1'])
    args = parser.parse_args()
    context = b.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
    reference_bank = b.Bank(ROOT/'docs/kling-studio-side/assets/male/studio32-side-chalk-sailor-v4.zip')
    initialize(context,reference_bank)
    output = ROOT/'.review-tmp/studio-seam-sleeves';output.mkdir(parents=True,exist_ok=True)
    for row in b.definitions('male'):
        if row['id'] not in args.items: continue
        gid = row['id'].replace('studio32-','studio32-side-').removesuffix('-v1')+'-v4'
        bank = b.Bank(ROOT/f'docs/kling-studio-side/assets/male/{gid}.zip')
        donor = (b.male_day if row['group']=='male-day' else b.male_evening).FabricDonor(row['definitionPath'])
        board = Image.new('RGB',(840,len(KEYS)*280),'#eee8dd');draw=ImageDraw.Draw(board);records=[]
        for i,fid in enumerate(KEYS):
            patch,own=bank.frame(fid);after,ao,scope,record=repair(row,donor,fid,patch,own);records.append(record)
            src=ctx.frames[fid];before=src.copy();before[own]=patch[own];composed=src.copy();composed[ao]=after[ao]
            n=b.point(ctx.registered[fid]['points'],'neck');box=(int(n[0])-20,int(n[1])-30,int(n[0])+120,int(n[1])+100)
            for col,(title,arr) in enumerate([('source',src),('V4',before),('sleeve prototype',composed)]):
                im=Image.fromarray(arr).crop(box).resize((280,260),Image.Resampling.NEAREST);board.paste(im,(col*280,i*280+20),im);draw.text((col*280+3,i*280+3),f'{fid} / {title}',fill='black')
            Image.fromarray(composed).save(output/f'{gid}-{fid}-after.png')
        board.save(output/f'{gid}-comparison.png')
        b.write_json(output/f'{gid}-metrics.json',records)
        print(gid, sum(r['changedPixels'] for r in records),flush=True)


if __name__ == '__main__': main()
