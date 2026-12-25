#!/usr/bin/env python3
"""Reconcile two already-shipped side garment permissions for one dress.

Only hand boundaries conflicting with the approved original tank are intersected
with that tank's original registration. Head, source, anchors and garment masks
stay unchanged. No geometry or color threshold grants new clothing ownership.
"""
import importlib.util
import json
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon

spec=importlib.util.spec_from_file_location('sidebuild',Path(__file__).with_name('build-studio32-side.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
ctx=b.load_context('female',registration_path=b.ROOT/'artwork/kling-side-expansion/templates/female.registration.json')
original_path=b.ROOT/'docs/kling-side-workspace/assets/female.registration.json'
original=json.loads(original_path.read_text());original={f['frameId']:f for f in original['frames']}
top=b.Bank(b.ROOT/'docs/kling-side-workspace/assets/female-top.garment.zip')
skirt=b.Bank(b.ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')
core=b.Bank(b.ROOT/'docs/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip')
core_reviews={(r['frameId'],r['label']):r for r in core.manifest.get('handProtectionReviews',[])}
reviews={(r['frameId'],r['label']):r for r in skirt.manifest.get('handProtectionReviews',[])}
# Source-bound cloth-only profile: every released pixel was already owned by
# the shipped tank and lay outside the tank's original protected head. This
# reconciles registration geometry, without authorizing one new anatomy pixel.
profile_frames=[]
for fid in sorted(ctx.frames):
    _,to=b.female_top_frame(ctx,fid,top,core)
    head=next(r for r in ctx.registered[fid]['protected']if r['label']=='head')
    old_head=next(r for r in original[fid]['protected']if r['label']=='head')
    cloth=to & b.runtime_polygon_mask(head['polygon']) & (ctx.frames[fid][:,:,3]>0)
    assert not (cloth & b.runtime_polygon_mask(old_head['polygon'])).any(),(fid,'Original head must stay exact')
    runs=[]
    for y in np.where(cloth.any(axis=1))[0]:
        xs=np.where(cloth[y])[0];split=np.split(xs,np.where(np.diff(xs)>1)[0]+1)
        runs.extend({'y':int(y),'x0':int(a[0]),'x1':int(a[-1])}for a in split)
    if runs:profile_frames.append({'frameId':fid,'runs':runs})
profile={'format':'gathria-neckline-cloth-permissions','version':1,'id':'female-side-studio-tank-cloth-v1','sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'frameWidth':512,'frameHeight':768,'frames':profile_frames}
b.write_json(b.ROOT/'artwork/kling-studio-side/female-neckline-cloth-v1.json',profile)
b.NECKLINE=profile;b.neckline_mask.cache_clear()
checks=[]
for fid in sorted(ctx.frames):
    _,to=b.female_top_frame(ctx,fid,top,core);_,so=skirt.frame(fid)
    prior=b.reviewed_protection(ctx,fid,list(reviews.values()))
    for region in ctx.registered[fid]['protected']:
        key=(fid,region['label']);before=reviews.get(key,region)
        overlap=to & b.runtime_polygon_mask(before['polygon']) & (ctx.frames[fid][:,:,3]>0)
        if not overlap.any():continue
        if region['label']=='head':
            assert not (overlap & ~b.neckline_mask(fid)).any(),('No new head permission',fid)
            continue
        previous_top=core_reviews.get(key)
        if previous_top is not None and not ((to|so)&b.runtime_polygon_mask(previous_top['polygon'])&(ctx.frames[fid][:,:,3]>0)).any():
            reviews[key]=previous_top
            continue
        old=next(r for r in original[fid]['protected'] if r['label']==region['label'])
        # Any added lower torso pixel already belongs to the shipped core blouse.
        polygons=[Polygon([(p['x'],p['y'])for p in x['polygon']]) for x in [before,old,region]]
        shape=polygons[0].intersection(polygons[1]).intersection(polygons[2])
        if shape.geom_type in ['MultiPolygon','GeometryCollection']:
            # Tiny disconnected intersections are not painted: explicit tank/
            # skirt ownership remains the sole write domain. Retain the main
            # hand region; all other source pixels stay byte-identical.
            parts=[g for g in shape.geoms if g.geom_type=='Polygon' and not g.is_empty]
            assert parts,(fid,'No common protected hand region')
            shape=max(parts,key=lambda g:g.area)
        assert shape.geom_type=='Polygon' and not shape.is_empty,(fid,shape.geom_type)
        if shape.interiors:
            print('INTERIORS',fid,[(Polygon(h).area,len(h.coords))for h in shape.interiors],flush=True)
        points=[{'x':float(x),'y':float(y)}for x,y in list(shape.exterior.coords)[:-1]]
        assert 3<=len(points)<=64,(fid,len(points))
        replacement=b.runtime_polygon_mask(points);limit=b.runtime_polygon_mask(region['polygon'])
        assert replacement.any() and not (replacement&~limit).any(),(fid,'subset')
        reviews[key]={'frameId':fid,'label':region['label'],'polygon':points,'reason':'Combine unchanged shipped tank and skirt ownership: intersect this registered hand with the original tank registration and the previously reviewed skirt hand boundary. Only already-approved tank cloth is newly exposed; original head, actual source skin, garment masks and source poses remain unchanged.'}
    after=b.reviewed_protection(ctx,fid,list(reviews.values()))
    assert not ((to|so)&after).any(),(fid,'remaining protected overlap')
    checks.append({'frameId':fid,'releasedOriginalTankClothPixels':int((to&prior).sum()),'newClothingOwnershipBeyondShippedTankOrCoreBlouse':0,'remainingProtectedOverlap':0,'topOwnershipSha256':b.sha(to.tobytes()),'skirtOwnershipSha256':b.sha(so.tobytes())})
output=b.ROOT/'artwork/kling-studio-side/female-hand-permissions.json'
b.write_json(output,{'format':'gathria-studio-side-hand-union','version':1,'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'originalTankRegistrationSha256':b.sha(original_path.read_bytes()),'tankSha256':b.sha(top.path.read_bytes()),'skirtSha256':b.sha(skirt.path.read_bytes()),'coreTopSha256':b.sha(core.path.read_bytes()),'inheritedNecklineProfile':b.NECKLINE['id'],'generatorSha256':b.sha(Path(__file__).read_bytes()),'reviews':list(reviews.values()),'frames':checks})
print(json.dumps({'file':str(output.relative_to(b.ROOT)),'reviewCount':len(reviews),'correctedFrames':sum(r['releasedOriginalTankClothPixels']>0 for r in checks),'newOwnership':0}))
