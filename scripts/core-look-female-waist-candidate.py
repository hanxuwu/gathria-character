#!/usr/bin/env python3
"""Review-only V10: trim floating upper-skirt cloth in source-transparent space."""
from pathlib import Path
import io,json,zipfile
from importlib.machinery import SourceFileLoader
import numpy as np
from PIL import Image,ImageDraw
from kling_wardrobe_common import load_source,protected_mask,sha

R=Path(__file__).resolve().parents[1];A=R/'artwork/core-look-release/female/waist-v10';O=R/'docs/core-look-release/female/waist-v10'
A.mkdir(parents=True,exist_ok=True);O.mkdir(parents=True,exist_ok=True)
C=Path('/tmp/core-look-release/female/waist-v10');C.mkdir(parents=True,exist_ok=True)
m=SourceFileLoader('female_finish_v10',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
srcbytes,manifest,config,source=load_source('female')
regbytes=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();regs={r['frameId']:r for r in json.loads(regbytes)['frames']}
path=R/'docs/kling-wardrobe/garments/female/ivory-wedding-dress-v9.zip';meta,bank=m.read_bank(path.read_bytes())
template=zipfile.ZipFile(R/'docs/kling-wardrobe/templates/female.wardrobe-template.zip')
YY,XX=np.indices((1056,704));records=[];rendered={}
for fid in manifest['animations']['jump']['frames']:
 fid=int(fid);base,own=bank[fid];src=source[fid]
 tank=np.array(Image.open(io.BytesIO(template.read(f'masks/{fid:03d}/tank.png'))))>0
 ys,xs=np.where(tank);jy=float(ys.max()-22)
 band=tank&(YY>=jy-5)&(YY<=jy+5);by,bx=np.where(band)
 left=float(bx.min()-3);right=float(bx.max()+3)
 # The source tank mask narrows where a foreground forearm occludes it.
 # Bound that measurement by the existing waist landmark, without changing
 # the immutable landmark or any source pixel.
 left=min(left,float(regs[fid]['points']['waistLeft']['x'])+16)
 dy=YY-jy;depth=np.maximum(dy,0)
 # The curve controls a garment silhouette only. Existing cloth texture is
 # retained pixel-exact, and every nontransparent source pixel is immutable.
 visible=own&(base[:,:,3]>0)
 rowleft=np.min(np.where(visible,XX,704),axis=1).astype(float)
 rowright=np.max(np.where(visible,XX,-1),axis=1).astype(float)
 j=int(round(jy));span=120;end=j+span
 def hermite(start,edge,slope):
  tangent=float((edge[end+8]-edge[end-8])/16)
  t=np.clip(dy/span,0,1)
  curve=(2*t**3-3*t*t+1)*start+(t**3-2*t*t+t)*slope*span+(-2*t**3+3*t*t)*edge[end]+(t**3-t*t)*tangent*span
  return np.where(dy<0,start+slope*dy,curve)
 leftcurve=hermite(left,rowleft,-.4);rightcurve=hermite(right,rowright,.4)
 # A compact temporal envelope around landing keeps all unrelated poses and
 # action boundaries exact. Both its entry/exit slopes are zero.
 phase=np.clip((fid-98)/4,0,1) if fid<=102 else np.clip((108-fid)/6,0,1)
 strength=float(phase*phase*(3-2*phase))
 l=rowleft[:,None]*(1-strength)+leftcurve*strength;r=rowright[:,None]*(1-strength)+rightcurve*strength
 coverage=np.clip(np.minimum(XX-l,r-XX)+.5,0,1)
 scope=(dy>=-50)&(dy<=120)&own&(base[:,:,3]>0)&(src[:,:,3]==0)&~protected_mask(regs[fid])&(strength>0)
 patch=base.copy();patch[scope,3]=np.rint(base[scope,3]*coverage[scope]).astype(np.uint8)
 ownership=own.copy();ownership[scope&(patch[:,:,3]==0)]=False
 # One native-pixel, softly blended outline sampled from the existing skirt
 # seam. The sample contains garment paint only, never generated anatomy.
 seam=visible&(YY>=jy-42)&(YY<=jy+38)&(src[:,:,3]==0)
 samples=base[seam,:3].astype(float)
 luminance=samples.mean(axis=1);dark=samples[luminance<=np.percentile(luminance,8)]
 outlinecolor=np.median(dark,axis=0)
 inward=np.minimum(XX-l,r-XX)
 edgeweight=np.clip(1.65-inward,0,1)*.42*strength
 edge=scope&ownership&(coverage>0)&(inward<1.65)&((l-rowleft[:,None]>1)|(rowright[:,None]-r>1))
 patch[edge,:3]=np.rint(base[edge,:3]*(1-edgeweight[edge,None])+outlinecolor*edgeweight[edge,None]).astype(np.uint8)
 changed=np.any(patch!=base,axis=2)|(own!=ownership)
 assert not (changed&(src[:,:,3]>0)).any();assert not (changed&protected_mask(regs[fid])).any()
 assert np.array_equal(base[~edge,:3],patch[~edge,:3]);assert not (ownership&~own).any()
 # Production V9 images are the reference composite. Since changed pixels
 # lie only on source-transparent old ownership, direct replacement is exact.
 before=np.array(Image.open(Path('/tmp/core-look-release/female/wedding/v9')/f'{fid}.png').convert('RGBA'));after=before.copy()
 after[changed]=src[changed];after[changed&ownership]=patch[changed&ownership]
 assert np.array_equal(before[src[:,:,3]>0],after[src[:,:,3]>0])
 assert np.array_equal(before[~changed],after[~changed])
 Image.fromarray(after).save(C/f'{fid}.png');rendered[fid]=(before,after)
 np.savez_compressed(C/f'{fid}.npz',patch=patch,ownership=ownership)
 records.append({'frameId':fid,'joinY':jy,'left':left,'right':right,'strength':strength,'changedPixels':int(changed.sum()),'removedOwnershipPixels':int((own&~ownership).sum()),'sourceVisiblePixelsExact':True,'protectedPixelsExact':True,'outsideThinNewOutlineRgbExact':True,'newOutlinePixels':int(edge.sum()),'outlineRgb':outlinecolor.tolist(),'ownershipAdded':0})

def flat(im):
 im=Image.fromarray(im) if isinstance(im,np.ndarray) else im
 b=Image.new('RGBA',im.size,'#eee9df');b.alpha_composite(im);return b.convert('RGB')
before,after=rendered[102]
b=Image.new('RGB',(1408,1092),'#eee9df');d=ImageDraw.Draw(b)
for i,im in enumerate([before,after]):b.paste(flat(im),(i*704,36));d.text((i*704+8,10),'V9 current' if i==0 else 'V10 candidate - upper skirt contour only',fill='#283c32')
b.save(O/'wedding-102-native-before-after.png')
crop=(170,620,510,820);b=Image.new('RGB',(1360,430),'#eee9df');d=ImageDraw.Draw(b)
for i,im in enumerate([before,after]):b.paste(flat(Image.fromarray(im).crop(crop)).resize((680,400),Image.Resampling.NEAREST),(i*680,30));d.text((i*680+8,8),'V9 current' if i==0 else 'V10 candidate',fill='#283c32')
b.save(O/'wedding-102-waist-native-2x.png')
b=Image.new('RGB',(352*6,528*2+30),'#eee9df');d=ImageDraw.Draw(b)
for c,fid in enumerate([99,100,101,102,103,104]):
 for r,im in enumerate(rendered[fid]):b.paste(flat(im).resize((352,528),Image.Resampling.LANCZOS),(c*352,30+r*528));d.text((c*352+8,8),str(fid),fill='#283c32')
b.save(O/'wedding-99-104-before-after.png')
report={'format':'gathria-female-waist-v10-candidate','status':'REVIEW_ONLY_NOT_PACKAGED','sourceSha256':sha(srcbytes),'registrationSha256':sha(regbytes),'baselineSha256':sha(path.read_bytes()),'newSourceOrDonorGenerated':False,'method':'Source-tank bottom-band guides a cubic Hermite waist-to-flare trim, tangent-matched to existing skirt120px below join. A thin softly blended outline samples existing garment seam color. Changes only source-transparent upper-skirt pixels, with smooth temporal onset99-102 and exit103-107. This is intentionally a garment silhouette change; original character source, all visible source/body pixels, head/hands, timing and registration remain exact. No ownership additions or permission changes.','records':records}
(A/'review.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
