#!/usr/bin/env python3
"""Pose-specific cloth fitting; anatomy, source clock and old editions stay fixed."""
import argparse
import importlib.util
import json
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('studio_side_base', ROOT/'scripts/build-studio32-side.py')
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
OUT = ROOT/'docs/kling-studio-pose-fit'
RECIPE = ROOT/'artwork/kling-studio-pose-fit/controls.json'
recipe = json.loads(RECIPE.read_text())
YY, XX = b.YY, b.XX
COORDS = np.stack([XX, YY, np.ones(XX.shape)], axis=-1)
KEYS = [58,61,63,65,67,69,71,73,75,78,81,84,87,89]


def runs(mask):
    result = []
    for y in np.where(mask.any(axis=1))[0]:
        xs = np.where(mask[y])[0]
        for group in np.split(xs, np.where(np.diff(xs)>1)[0]+1):
            result.append([int(y), int(group[0]), int(group[-1])])
    return result


@lru_cache(maxsize=107)
def shape(fid):
    source = ctx.frames[fid]
    patch, own = reference.frame(fid)
    p = ctx.registered[fid]['points']
    neck = b.point(p,'neck')
    wl, wr = b.point(p,'waistLeft'), b.point(p,'waistRight')
    waist = (wl+wr)/2
    protected = b.reviewed_protection(ctx,fid,reference.manifest.get('handProtectionReviews',[]))
    target = interpolate(fid).reshape(3,2)+neck
    cap, c0, c1 = target
    line = c1-c0
    normal = np.array([-line[1],line[0]])/np.linalg.norm(line)
    if (cap-(c0+c1)/2)@normal<0:
        normal = -normal
    along = ((XX-c0[0])*line[0]+(YY-c0[1])*line[1])/(line@line)
    distance = (XX-c0[0])*normal[0]+(YY-c0[1])*normal[1]-2*np.sin(np.pi*np.clip(along,0,1))
    roi = ((XX<neck[0]-17)&(XX>target[:,0].min()-48)&
           (YY>target[:,1].min()-35)&(YY<min(waist[1]-10,target[:,1].max()+20))&~protected)
    raw_tank = ctx.masks(fid)['top']
    tank = raw_tank|nd.binary_fill_holes(nd.binary_closing(raw_tank,iterations=3))
    silhouette = nd.distance_transform_edt(source[:,:,3]>=128)-nd.distance_transform_edt(source[:,:,3]<128)
    alpha = np.clip(distance+.5,0,1)*np.clip(silhouette+1.5,0,1)*roi
    alpha *= np.clip((9-nd.distance_transform_edt(tank))/9,0,1)
    alpha *= np.clip((neck[0]-17-XX)/14,0,1)
    # The old oversized sleeve can continue below the new paint area. Restore
    # that distal cloth too; otherwise it survives as a detached stripe.
    restore_roi = ((XX<neck[0]-17)&(XX>target[:,0].min()-48)&
                   (YY>target[:,1].min()-35)&(YY<waist[1]+25)&~protected)
    restore = restore_roi&own&~tank&((distance<.5)|(silhouette < -1.5))
    # The hem is measured from the published cloth silhouette, not estimated
    # skeleton height. Never deform body pixels to accommodate a garment.
    slope = np.clip((wr[1]-wl[1])/max(1,wr[0]-wl[0]),-.45,.45)
    wy = waist[1]+slope*(XX-waist[0])
    active = own&(patch[:,:,3]>128)
    extent = np.percentile((YY-wy)[active],99.5)
    raw = (YY-neck[1]+5)/np.maximum(40,wy-neck[1]+5)
    v = np.clip((YY-neck[1]+5)/np.maximum(40,wy+extent-neck[1]+5),0,1)
    # Sleeve pixels can cross below the registered waist during crouching.
    # They must never receive torso/hem texture (or repaint restored arm skin).
    weight = np.clip((raw-.72)/.2,0,1)*active*tank*~roi*~protected
    weight *= np.clip((nd.distance_transform_edt(active)-1)/2,0,1)
    scope = roi|restore|(weight>0)
    return target,alpha,restore,v,weight,scope,protected


def fit(row, donor, fid, patch, own):
    if fid not in recipe['frameScope']:
        return patch.copy(),own.copy(),None
    source = ctx.frames[fid]
    before = source.copy();before[own] = patch[own]
    target,alpha,restore,v,weight,scope,protected = shape(fid)
    d = row['definition']
    key = row['id'].removeprefix('studio32-').removesuffix('-v1')
    outer,inner = recipe['donorHemVertices'][key]
    donor_controls = np.array([d['nearChain'][0],d['near'][outer],d['near'][inner]],float)
    transform = np.linalg.solve(np.column_stack([target,np.ones(3)]),donor_controls)
    uv = COORDS@transform
    color = donor.sample(row['id'],'near',uv[:,:,0],uv[:,:,1])
    after = before.copy();after[restore] = source[restore]
    a = alpha[:,:,None];sa = after[:,:,3:4]/255;fa = a+sa*(1-a)
    out = np.zeros_like(after)
    out[:,:,:3] = np.rint(np.clip((color*a+after[:,:,:3]*sa*(1-a))/np.maximum(fa,1e-8),0,255)).astype(np.uint8)
    out[:,:,3] = np.rint(fa[:,:,0]*255).astype(np.uint8)
    # Existing traced torso art is reprojected only inside the lower cloth band.
    p = ctx.registered[fid]['points'];neck = b.point(p,'neck')
    wl,wr = b.point(p,'waistLeft'),b.point(p,'waistRight');waist = (wl+wr)/2
    center = (neck[0]+10)*(1-v)+(waist[0]+8)*v
    width = max(75,wr[0]-wl[0])*(1.18-.18*v)
    ta,tb = np.array(d['axis'],float)
    sx = ta[0]*(1-v)+tb[0]*v+(XX-center)/width*(d['width'][0]*(1-v)+d['width'][1]*v)*.72
    sy = ta[1]*(1-v)+tb[1]*v
    cloth = donor.sample(row['id'],'torso',sx,sy)
    cloth = b.ink_and_shade(cloth,geometry.frame(fid)[0],own)[:,:,:3]
    out[:,:,:3] = np.rint(out[:,:,:3]*(1-weight[:,:,None])+cloth*weight[:,:,None]).astype(np.uint8)
    # Preserve hidden RGB and every bit outside the explicitly authored scope.
    out[~scope|protected] = before[~scope|protected]
    changed = np.any(out!=before,axis=2)
    assert not (changed&protected).any()
    revised = patch.copy();ownership = own.copy()
    # A light fabric can exactly match a source tank pixel. RGB equality is
    # not evidence that existing cloth ownership should disappear. Release
    # old ownership only in the explicitly restored distal sleeve area.
    ownership[changed] = (own&~restore)[changed]|np.any(out[changed]!=source[changed],axis=1)
    revised[changed] = 0
    revised[changed&ownership] = out[changed&ownership]
    assert not (own&~ownership&ctx.masks(fid)['top']).any(),'Original tank exposed'
    assert not revised[~ownership].any()
    record = {'frameId':fid,'changedPixels':int(changed.sum()),'addedOwnership':int((ownership&~own).sum()),
              'releasedOwnership':int((own&~ownership).sum()),'protectedChangedPixels':0,
              'patchSha256':b.sha(revised.tobytes()),'ownershipSha256':b.sha(ownership.tobytes())}
    return revised,ownership,record


def main():
    global ctx,reference,geometry,interpolate
    p = argparse.ArgumentParser();p.add_argument('--group',choices=['day','evening']);p.add_argument('--items',nargs='*');p.add_argument('--package',action='store_true');args = p.parse_args()
    frozen = b.sha(Path(__file__).read_bytes())
    ctx = b.load_context('male',registration_path=ROOT/'artwork/kling-side-expansion/templates/male.registration.json')
    assert ctx.source_sha256==recipe['sourceSha256'] and ctx.registration_sha256==recipe['registrationSha256']
    reference = b.Bank(ROOT/'docs/kling-studio-side/assets/male/studio32-side-chalk-sailor-v3.zip')
    geometry = b.Bank(ROOT/'docs/core-look-release/side/assets/male-shirt.garment.zip')
    keys = sorted(map(int,recipe['controls']))
    offsets = [np.array(recipe['controls'][str(fid)])-b.point(ctx.registered[fid]['points'],'neck')for fid in keys]
    interpolate = PchipInterpolator(keys,np.array(offsets).reshape(len(keys),6),axis=0)
    rows = [r for r in b.definitions('male')if(not args.group or r['group']=='male-'+args.group)and(not args.items or r['id']in args.items)]
    for row in rows:
        gid = row['id'].replace('studio32-','studio32-side-')[:-2]+'v4';previous = gid[:-2]+'v3'
        baseline = b.Bank(ROOT/f'docs/kling-studio-side/assets/male/{previous}.zip')
        donor = (b.male_day if row['group']=='male-day'else b.male_evening).FabricDonor(row['definitionPath'])
        frames = {};owns = {};audit = []
        ids = list(range(107))if args.package else KEYS
        for fid in ids:
            patch,own = baseline.frame(fid)
            if fid in recipe['frameScope']:
                assert np.array_equal(own,reference.frame(fid)[1]),(gid,fid,'Scoped silhouettes differ')
            frames[fid],owns[fid],record = fit(row,donor,fid,patch,own)
            if record is not None:audit.append(record)
        folder = OUT/('release'if args.package else'prototype')/gid;folder.mkdir(parents=True,exist_ok=True)
        for page in [0,7]:
            board = Image.new('RGB',(880,7*270),'#eee8dd');draw = ImageDraw.Draw(board)
            for i,fid in enumerate(KEYS[page:page+7]):
                src = ctx.frames[fid];p,o = baseline.frame(fid);before = src.copy();before[o] = p[o]
                after = src.copy();after[owns[fid]] = frames[fid][owns[fid]]
                n = b.point(ctx.registered[fid]['points'],'neck');box = (int(n[0])-130,int(n[1])-55,int(n[0])+90,int(n[1])+70)
                for col,(label,arr)in enumerate([('V3',before),('V4',after)]):
                    im = Image.fromarray(arr).crop(box).resize((440,250),Image.Resampling.NEAREST)
                    board.paste(im,(col*440,i*270+20),im);draw.text((col*440+5,i*270+3),f'{label} {gid} / {fid}',fill='black')
            board.save(folder/f'comparison-{page}.jpg',quality=94)
        inputs = [Path(__file__),RECIPE,ROOT/'scripts/build-studio32-side.py',ROOT/'scripts/kling_side_authoring.py',baseline.path,reference.path,geometry.path,row['definitionPath'],donor.path,
                  ROOT/'scripts/studio32-male-day-build.py',ROOT/'scripts/studio32-male-evening-build.py',ROOT/'scripts/prepare-kling-warm-date-male.py',
                  ROOT/'docs/kling-side-workspace/assets/male.source.zip',ROOT/'artwork/kling-side-expansion/templates/male.registration.json']
        report = {'id':gid,'previousId':previous,'character':'male','group':'studio-'+row['group'].split('-')[1],'slot':'top',
                  'baseline':{'file':str(baseline.path.relative_to(ROOT)),'sha256':b.sha(baseline.path.read_bytes())},'frames':audit,'unchangedFrames':[i for i in range(107)if i not in recipe['frameScope']],
                  'inputsSha256':{str(p.relative_to(ROOT)):b.sha(p.read_bytes())for p in inputs}}
        if args.package:
            assert frozen==b.sha(Path(__file__).read_bytes()),'Authoring code changed during generation'
            target = ROOT/f'docs/kling-studio-side/assets/male/{gid}.zip';assert not target.exists(),target
            result = b.pack_reviewed(ctx,baseline.manifest.get('handProtectionReviews',[]),gid,baseline.manifest['name'].replace('袖口修订','姿势修订'),'top',frames,target,
                baseline.manifest['provenance']+' V4 source-shaped left sleeve fitted in poses58–90 with recorded garment-local controls and traced sleeve art. Lower cloth UV follows its visible hem. Source, registration, head/hands, motion and every other pose stay exact. See docs/kling-studio-pose-fit/README.md.',owns,painting_mode='patch')
            report.update(url='/'+str(target.relative_to(ROOT)),sha256=result['sha256'],bytes=result['bytes'])
        b.write_json(folder/'audit.json',report);print(json.dumps({'id':gid,'changedFrames':len(audit),'changedPixels':sum(f['changedPixels']for f in audit)}),flush=True)
    if args.package and args.group=='day':
        b.write_json(OUT/'scope.json',{'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'frames':[{'frameId':fid,'controls':shape(fid)[0].tolist(),'repairRuns':runs(shape(fid)[5])}for fid in recipe['frameScope']]})


if __name__=='__main__':main()
