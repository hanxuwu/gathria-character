#!/usr/bin/env python3
"""Fit the 32 approved Studio designs to the independently registered side source.

Only traced cloth is sampled. Native side silhouettes and reviewed ownership are
retained; original faces, limbs outside cloth, source frames and timing are never
rescaled or repainted. Hidden fabric is authored completion, not recovered video.
"""
from pathlib import Path
from functools import lru_cache
import argparse
import importlib.util
import io
import json
import zipfile
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from kling_side_authoring import ROOT, load_context, pack_garment, sha, runtime_polygon_mask

OUT = ROOT / 'docs/kling-studio-side'
YY, XX = np.indices((768, 512), dtype=np.float32)
KEYS = {'male': [0, 24, 30, 42, 48, 58, 67, 73, 78, 89, 97, 106],
        'female': [0, 20, 24, 34, 42, 51, 60, 67, 73, 89, 97, 101]}


def module(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / filename)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


male_day = module('studio_side_male_day', 'studio32-male-day-build.py')
male_evening = module('studio_side_male_evening', 'studio32-male-evening-build.py')
female = module('studio_side_female', 'capsule24-female-common.py')


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


class Bank:
    def __init__(self, path):
        self.path = Path(path)
        with zipfile.ZipFile(self.path) as z:
            self.files = {n: z.read(n) for n in z.namelist()}
        self.manifest = json.loads(self.files['manifest.json'])
        self.frames = {f['frameId']: f for f in self.manifest['frames']}
        self.pages = [np.asarray(Image.open(io.BytesIO(self.files[p['file']])).convert('RGBA')) for p in self.manifest['pages']]
        self.masks = [np.asarray(Image.open(io.BytesIO(self.files[p['maskFile']])).convert('RGBA'))[:, :, 3] > 0 for p in self.manifest['pages']]

    def frame(self, fid):
        e = self.frames[fid]; r, o = e['rect'], e['offset']
        crop = np.s_[r['y']:r['y']+r['height'], r['x']:r['x']+r['width']]
        dest = np.s_[o['y']:o['y']+r['height'], o['x']:o['x']+r['width']]
        rgba = np.zeros((768, 512, 4), np.uint8); own = np.zeros((768, 512), bool)
        rgba[dest] = self.pages[e['page']][crop]; own[dest] = self.masks[e['page']][crop]
        return rgba, own


NECKLINE_PATH = ROOT/'artwork/kling-studio-side/female-neckline-cloth-v1.json'
# The permission preparer bootstraps this module before writing its new map.
NECKLINE = json.loads(NECKLINE_PATH.read_text()) if NECKLINE_PATH.exists() else next(p for p in json.loads((ROOT/'artwork/wardrobe-coverage/neckline-profiles-v1.json').read_text())['profiles'] if p['id']=='female-side-tailored-neckline-cloth-v1')

@lru_cache(maxsize=128)
def neckline_mask(fid):
    mask=np.zeros((768,512),bool)
    for f in NECKLINE['frames']:
        if f['frameId']==fid:
            for r in f['runs']:mask[r['y'],r['x0']:r['x1']+1]=True
    return mask

def reviewed_protection(ctx, fid, reviews):
    mask = np.zeros((768, 512), bool)
    for region in ctx.registered[fid]['protected']:
        review = next((r for r in reviews if r['frameId'] == fid and r['label'] == region['label']), None)
        assert review is None or region['label'] != 'head'
        region_mask = runtime_polygon_mask(review['polygon'] if review else region['polygon'])
        if region['label']=='head' and ctx.identity=='female':
            assert ctx.source_sha256==NECKLINE['sourceSha256'] and ctx.registration_sha256==NECKLINE['registrationSha256']
            region_mask &= ~neckline_mask(fid)
        mask |= region_mask
    return mask & (ctx.frames[fid][:, :, 3] > 0)


def pack_reviewed(ctx, reviews, *args, **kwargs):
    # Preserve the exact previously reviewed V2 hand permissions. The native
    # packer has a V1-only interface, so a read-only context adapter validates
    # its pixels with those same permissions before writing a V2 manifest.
    class ReviewedContext:
        def __getattr__(self, key):
            return getattr(ctx, key)
        def protected_mask(self, fid):
            return reviewed_protection(ctx, fid, reviews)
    report = pack_garment(ReviewedContext(), *args, **kwargs)
    target = Path(args[4])
    with zipfile.ZipFile(target) as z:
        files = {n: z.read(n) for n in z.namelist()}
    manifest = json.loads(files['manifest.json'])
    if reviews:
        manifest.update(version=2, handProtectionReviews=reviews)
    if ctx.identity=='female':
        manifest.update(version=3,necklinePermissionProfile=NECKLINE['id'])
    files['manifest.json'] = (json.dumps(manifest,ensure_ascii=False,indent=2)+'\n').encode()
    with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED) as z:
        for name,data in sorted(files.items()):
            info=zipfile.ZipInfo(name,(2026,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,data)
    report.update(sha256=sha(target.read_bytes()), bytes=target.stat().st_size,
                  inheritedHandProtectionReviews=reviews)
    return report


def point(points, name):
    p = points[name]
    return np.array([p['x'], p['y']], np.float32)


def definitions(character):
    rows = []
    groups = [f'{character}-day', f'{character}-evening']
    for group in groups:
        release = json.loads((ROOT / f'docs/kling-studio-32/{group}/release.json').read_text())
        for item in release['items']:
            record = dict(item)
            record['group'] = group
            if character == 'male':
                path = ROOT / item.get('definition', item.get('donorDefinitions'))['file']
            else:
                path = ROOT / ('artwork/kling-studio-32/female-day/city-v2/donors.json' if item['id'] == 'studio32-city-houndstooth-v1' else
                               'artwork/kling-studio-32/female-day/source/donors.json' if group == 'female-day' else
                               'artwork/kling-studio-32/female-evening/donors.json')
            spec = json.loads(path.read_text()); record['definitionPath'] = path
            record['definition'] = spec['items'][item['id']]; record['spec'] = spec
            rows.append(record)
    return rows


def ink_and_shade(rgb, base, own):
    active = own & (base[:, :, 3] > 0)
    lum = base[:, :, :3].astype(np.float32) @ np.array([.2126, .7152, .0722], np.float32)
    median = max(30, np.median(lum[active]))
    shade = np.clip(lum / median, .3, 1.25)
    edge = nd.distance_transform_edt(active) <= 1.5
    strength = np.where(edge, .65, .12)
    result = base.copy()
    result[active, :3] = np.rint(np.clip(rgb[active] * (1-strength[active,None]+strength[active,None]*shade[active,None]), 0, 255)).astype(np.uint8)
    assert np.array_equal(result[:, :, 3], base[:, :, 3])
    assert np.array_equal(result[~own], base[~own])
    return result


def male_paint(row, donor, ctx, fid, base, own):
    gid, d = row['id'], row['definition']; p = ctx.registered[fid]['points']
    neck, wl, wr = [point(p, k) for k in ['neck', 'waistLeft', 'waistRight']]
    waist = (wl+wr)/2; slope = np.clip((wr[1]-wl[1])/max(1, wr[0]-wl[0]), -.45, .45)
    wy = waist[1] + slope*(XX-waist[0])
    v = np.clip((YY-neck[1]+5)/np.maximum(40, wy-neck[1]+5), 0, 1)
    center = (neck[0]+10)*(1-v)+(waist[0]+8)*v
    width = max(75, wr[0]-wl[0])*(1.18-.18*v)
    a, b = np.array(d['axis'], float)
    sx = a[0]*(1-v)+b[0]*v+(XX-center)/width*(d['width'][0]*(1-v)+d['width'][1]*v)*.72
    sy = a[1]*(1-v)+b[1]*v
    rgb = donor.sample(gid, 'torso', sx, sy)
    # The registered source arm masks determine depth, while the released
    # shirt owns the actual sleeve boundary; UV fitting grants no new pixels.
    arm = ctx.source_visible_segments(fid)['masks']
    for side in ['far', 'near']:
        s, e = point(p, side+'Shoulder'), point(p, side+'Elbow')
        axis = e-s; length = max(1, float(np.linalg.norm(axis))); unit = axis/length
        dx, dy = XX-s[0], YY-s[1]
        phase = (dx*unit[0]+dy*unit[1])/(length*.65)
        cross = dx*(-unit[1])+dy*unit[0]
        distance = np.hypot(dx-axis[0]*np.clip(phase*.65,0,1), dy-axis[1]*np.clip(phase*.65,0,1))
        support = arm[side+'UpperArm'] | arm[side+'Forearm']
        support = nd.binary_dilation(support, iterations=5)
        sleeve = own & support & (phase < 1.1) & (distance < (30 if side=='near' else 23))
        a, b = np.array(d[side+'Chain'], float); vec = b-a; normal = np.array([-vec[1],vec[0]])/np.linalg.norm(vec)
        t = np.clip(phase,-.35,1)
        width = np.interp(t,[0,1],d[side+'Width'])
        u = cross/(23 if side=='near' else 17)
        tx = a[0]+vec[0]*t+normal[0]*u*width
        ty = a[1]+vec[1]*t+normal[1]*u*width
        color = donor.sample(gid, side, tx, ty)*(1 if side=='near' else .94)
        rgb[sleeve] = color[sleeve]
    return ink_and_shade(rgb, base, own)


@lru_cache(maxsize=4)
def safe_female_texture(item, region):
    field, inside = female.texture(item, region)
    field = field.copy()
    d = female.SPEC['items'][item]
    if region == 'skirt' and 'sideCompletion' in d:
        c = d['sideCompletion']; mask = female.polygon(c['rightRibbonFragmentPolygon'], (inside.shape[1], inside.shape[0]))
        y, x = np.indices(inside.shape, dtype=np.float32)
        l,r = c['safeClothX']; span=r-l; phase=np.mod(x-l,2*span)
        sx=l+np.where(phase<=span,phase,2*span-phase);sy=np.maximum(y,c['safeClothMinY'])
        valid = mask & inside
        replacement = female.sample(item,region,sx,sy)
        field[valid] = replacement[valid]
    return field, inside


def dress_sample(item, region, sx, sy):
    field, inside = safe_female_texture(item, region)
    # Complete off-trace coordinates from nearby cloth, never by repeating
    # a bow, collar or hem motif across the hidden side of the dress.
    return np.stack([nd.map_coordinates(field[:,:,c],[sy,sx],order=1,mode='nearest')for c in range(3)],axis=2)


def female_top_frame(ctx, fid, tank, core):
    base, own = tank.frame(fid); painted, reviewed = core.frame(fid)
    p=ctx.registered[fid]['points']
    ns,fs,wl,wr=[point(p,k)for k in ['nearShoulder','farShoulder','waistLeft','waistRight']]
    torso=Image.new('L',(512,768));ImageDraw.Draw(torso).polygon([tuple(x)for x in [ns,fs,wr,wl]],fill=255)
    waist=(wl[1]+wr[1])/2;neck=point(p,'neck')
    # Cover source midriff islands only where the shipped blouse already owns
    # lower torso cloth. Arm crossings and neckline protection remain intact.
    extra=reviewed & ~own & (np.asarray(torso)>0) & (YY>neck[1]+.5*(waist-neck[1]))
    extra &= ~ctx.protected_mask(fid,'head')
    base[extra]=painted[extra];own=own|extra
    return base,own


def female_paint(row, ctx, fid, top, top_own, skirt, skirt_own):
    d, gid = row['definition'], row['id']; p=ctx.registered[fid]['points']
    wl,wr,neck=[point(p,k)for k in ['waistLeft','waistRight','neck']]
    center=(wl[0]+wr[0])/2; slope=np.clip((wr[1]-wl[1])/max(1,wr[0]-wl[0]),-.4,.4)
    waist=(wl[1]+wr[1])/2;wy=waist+slope*(XX-center)
    v=np.clip((YY-neck[1])/np.maximum(35,wy-neck[1]),0,1)
    donor_center=d['neckDip'][0]*(1-v)+(d['waist'][0]+d['waist'][1])/2*v
    body_center=(neck[0]+6)*(1-v)+(center+5)*v
    sx=donor_center+(XX-body_center)/max(68,wr[0]-wl[0])*d['torsoWidth']*.85
    sy=d['neckDip'][1]*(1-v)+d['waist'][2]*v
    rgb=dress_sample(gid,'torso',sx,sy)
    # Shoulder straps map the real painted shoulder fabric above neckline dip.
    above=YY<neck[1]
    sy2=d['neckTop']+np.clip((YY-(neck[1]-22))/22,0,1)*(d['neckDip'][1]-d['neckTop'])
    high=dress_sample(gid,'torso',sx,sy2);rgb[above]=high[above]
    top_out=ink_and_shade(rgb,top,top_own)
    ys,xs=np.where(skirt_own & (skirt[:,:,3]>0))
    hem=float(np.percentile(ys-slope*(xs-center),99.8)); length=max(38,hem-waist)
    raw=(YY-wy)/length;v=np.clip(raw,0,1)
    # Use the existing side skirt's pose-specific centre and breadth. Width
    # derives from its intact silhouette, with no per-row outline chasing.
    shift=float(np.clip(np.median(xs)-center,-50,50))
    width=max(95,float(np.percentile(np.abs(xs-center-shift*np.clip((ys-waist)/length,0,1))/(1+.75*np.clip((ys-waist)/length,0,1)),99))*2)
    dl,dr,dt=d['waist'];hl,hr,hb=d['sourceHem']
    span=(dr-dl)*(1-v)+(hr-hl)*v
    dc=(dl+dr)/2*(1-v)+(hl+hr)/2*v
    sx=dc+(XX-center-shift*v)/(width*(1+.75*v))*span*.95
    sy=dt+d.get('skirtTopInset',3)+v*(hb-dt-d.get('skirtTopInset',3))
    rgb=dress_sample(gid,'skirt',sx,sy)
    skirt_out=ink_and_shade(rgb,skirt,skirt_own)
    own=top_own|skirt_own;out=top_out.copy();out[skirt_own]=skirt_out[skirt_own]
    assert not out[~own].any()
    return out,own


def contact(images,path,title):
    width=256;h=405;sheet=Image.new('RGB',(width*4,h*((len(images)+3)//4)), '#e7e3dc');draw=ImageDraw.Draw(sheet)
    for i,(fid,pixels) in enumerate(images):
        im=Image.fromarray(pixels);im.thumbnail((width,384));bg=Image.new('RGBA',im.size,'#e7e3dc');bg.alpha_composite(im)
        x=(i%4)*width;y=(i//4)*h;sheet.paste(bg.convert('RGB'),(x,y+20));draw.text((x+5,y+4),f'{title} / {fid}',fill='#252525')
    path.parent.mkdir(parents=True,exist_ok=True);sheet.save(path)


def run(character, ids, prototype, output):
    ctx=load_context(character,registration_path=ROOT/f'artwork/kling-side-expansion/templates/{character}.registration.json')
    if character=='male':
        top=Bank(ROOT/'docs/core-look-release/side/assets/male-shirt.garment.zip')
        bottom=Bank(ROOT/'docs/kling-side-expansion/assets/male-trousers.garment.zip')
    else:
        top=Bank(ROOT/'docs/kling-side-workspace/assets/female-top.garment.zip')
        core=Bank(ROOT/'docs/core-look-continuity/side/assets/female-continuous-sleeve.garment.zip')
        bottom=Bank(ROOT/'docs/kling-side-expansion/assets/female-skirt.garment.zip')
    reviews=(top if character=='male' else bottom).manifest.get('handProtectionReviews',[])
    if character=='female':
        permissions=json.loads((ROOT/'artwork/kling-studio-side/female-hand-permissions.json').read_text())
        assert permissions['sourceSha256']==ctx.source_sha256 and permissions['registrationSha256']==ctx.registration_sha256
        reviews=permissions['reviews']
    rows=definitions(character);rows=[r for r in rows if not ids or r['id'] in ids]
    results=[]
    coordinate_banks={}
    for row in rows:
        gid=row['id'];new_id=gid.replace('studio32-','studio32-side-');d=row['definition'];path=row['definitionPath']
        shoes=None
        if character=='male':
            bottom_id='studio32-side-ochre-trousers-v1' if row['preset']['selection']['bottom']=='ochre-chinos-v1' else 'studio32-side-navy-trousers-v1'
            for key in [bottom_id,'studio32-side-brown-shoes-v1']:
                if key not in coordinate_banks:coordinate_banks[key]=Bank(OUT/'assets/male'/f'{key}.zip')
            bottom=coordinate_banks[bottom_id]
            if row['preset']['selection']['shoes']:shoes=coordinate_banks['studio32-side-brown-shoes-v1']
        if character=='male':donor=(male_day if row['group']=='male-day' else male_evening).FabricDonor(path)
        else:
            female.SOURCE=path.parent;female.SPEC=row['spec'];female.texture.cache_clear();safe_female_texture.cache_clear()
        frames={};ownership={};images=[];audit=[]
        for fid in (KEYS[character] if prototype else sorted(ctx.frames)):
            base,own=(female_top_frame(ctx,fid,top,core) if character=='female' else top.frame(fid));lower,lo=bottom.frame(fid)
            withheld=own & reviewed_protection(ctx,fid,reviews)
            assert not withheld.any(),(gid,fid,'Tank cloth must remain fully covered')
            if character=='male':out=male_paint(row,donor,ctx,fid,base,own)
            else:out,own=female_paint(row,ctx,fid,base,own,lower,lo)
            assert not (own & reviewed_protection(ctx,fid,reviews)).any(),(gid,fid,'protected overlap')
            composed=ctx.frames[fid].copy()
            if character=='male':
                if shoes is not None:
                    shoe,sho=shoes.frame(fid);composed[sho]=shoe[sho]
                composed[lo]=lower[lo]
            composed[own]=out[own]
            assert not out[~own].any()
            frames[fid]=out;ownership[fid]=own
            audit.append({'frameId':fid,'patchRgbaSha256':sha(out.tobytes()),'ownershipSha256':sha(own.tobytes()),'protectedExact':True,'withheldOriginalTopPixels':int(withheld.sum())})
            if fid in KEYS[character]:
                images.append((fid,composed));target=output/character/gid/f'native-{fid}.png';target.parent.mkdir(parents=True,exist_ok=True);Image.fromarray(composed).save(target)
        contact(images,output/character/gid/'contact.jpg',gid.replace('studio32-','').replace('-v1',''))
        result={'id':new_id,'originalId':gid,'name':d['cnName'],'group':row['group'],'sourceSha256':ctx.source_sha256,'registrationSha256':ctx.registration_sha256,'definition':str(path.relative_to(ROOT)),'definitionSha256':sha(path.read_bytes()),'generatorSha256':sha(Path(__file__).read_bytes()),'frames':audit,'prototype':prototype}
        input_files=[top.path,bottom.path,path,ROOT/f'artwork/kling-side-expansion/templates/{character}.registration.json',ROOT/f'docs/kling-side-workspace/assets/{character}.source.zip',ROOT/'scripts/kling_side_authoring.py']
        if character=='female':input_files.extend([core.path,NECKLINE_PATH,ROOT/'artwork/kling-studio-side/female-hand-permissions.json',ROOT/'scripts/capsule24-female-common.py',path.parent/d['image']])
        else:input_files.extend([donor.path,ROOT/'scripts/prepare-kling-warm-date-male.py',ROOT/f'scripts/studio32-{row["group"]}-build.py'])
        if shoes is not None:input_files.append(shoes.path)
        result['inputsSha256']={str(p.resolve().relative_to(ROOT)):sha(p.read_bytes())for p in input_files}
        if not prototype:
            proof=json.loads((OUT/'prototypes'/character/gid/'audit.json').read_text())
            assert proof['generatorSha256']==result['generatorSha256'] and proof['inputsSha256']==result['inputsSha256']
            actual={a['frameId']:a for a in audit}
            assert all(a==actual[a['frameId']] for a in proof['frames']),(gid,'Prototype changed')
            target=OUT/'assets'/character/f'{new_id}.zip'
            assert not target.exists(),f'Preserve released asset {target}'
            description=f'Studio32 original design {gid}, sampled from cloth-only donor traces {result["definition"]} SHA256 {result["definitionSha256"]}. Independently fitted to exact native side source and reviewed registration. New hidden fabric is authored completion; no generated anatomy. Male inherits core side shirt geometry; female combines original sleeveless top with reviewed side skirt. Body pixels outside these masks, all source frames and motion remain exact. Builder SHA256 {result["generatorSha256"]}.'
            packed=pack_reviewed(ctx,reviews,new_id,'风格系列 · '+d['cnName'],'top' if character=='male' else 'fullBody',frames,target,description,ownership,painting_mode='patch')
            result.update(file=str(target.relative_to(ROOT)),sha256=packed['sha256'],bytes=packed['bytes'])
            write_json(output/character/gid/'pack-audit.json',packed)
        write_json(output/character/gid/'audit.json',result);results.append(result)
        print(json.dumps({'character':character,'id':gid,'frames':len(frames),'prototype':prototype}),flush=True)
    write_json(output/f'{character}-summary.json',{'character':character,'prototype':prototype,'items':results})


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--character',choices=['male','female'],required=True);parser.add_argument('--items',nargs='*');parser.add_argument('--prototype',action='store_true');parser.add_argument('--output',type=Path);args=parser.parse_args()
    run(args.character,args.items,args.prototype,args.output or OUT/('prototypes' if args.prototype else 'release'))
