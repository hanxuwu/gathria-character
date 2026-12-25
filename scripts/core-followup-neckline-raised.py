#!/usr/bin/env python3
"""Independent raised collar artwork plus explicit new occlusion profile, never skin repaint."""
from pathlib import Path
from importlib.machinery import SourceFileLoader
import json,argparse,zipfile
import numpy as np
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from PIL import Image,ImageDraw
from kling_wardrobe_common import load_source,protected_mask,sha,save_garment
R=Path(__file__).resolve().parents[1];A=R/'artwork/core-look-followup/neckline';O=R/'docs/core-look-followup/neckline/raised-collar';T=Path('/tmp/core-followup-neckline/raised-collar')
for p in [O,T]:p.mkdir(parents=True,exist_ok=True)
m=SourceFileLoader('raised_neck_bank',str(R/'scripts/finish-female-neckline-coverage.py')).load_module()
srcbytes,manifest,_,source=load_source('female');regbytes=(R/'docs/kling-wardrobe/registration/female.json').read_bytes();regs={f['frameId']:f for f in json.loads(regbytes)['frames']}
controls={
89:{'x0':350,'x1':438,'y0':565,'y1':675,'curve':[[350,570],[360,590],[375,630],[398,644],[417,647],[430,631],[438,602]],'crop':[300,560,480,730]},
90:{'x0':350,'x1':438,'y0':510,'y1':590,'curve':[[350,516],[360,538],[375,552],[395,554],[417,551],[430,542],[438,530]],'crop':[300,480,480,650]},
91:{'x0':350,'x1':438,'y0':445,'y1':530,'curve':[[350,454],[360,468],[375,485],[398,493],[415,489],[430,476],[438,452]],'crop':[300,425,480,595]},
92:{'x0':344,'x1':430,'y0':405,'y1':490,'curve':[[344,412],[355,432],[370,447],[393,458],[412,456],[425,446],[430,440]],'crop':[300,390,480,560]},
99:{'x0':340,'x1':421,'y0':385,'y1':453,'curve':[[340,393],[350,411],[366,421],[387,426],[405,423],[416,408],[421,397]],'crop':[300,360,480,530]},
100:{'x0':334,'x1':422,'y0':405,'y1':490,'curve':[[334,411],[344,430],[360,447],[383,456],[404,452],[416,442],[422,428]],'crop':[300,380,480,550]},
101:{'x0':339,'x1':424,'y0':474,'y1':545,'curve':[[339,480],[350,499],[365,508],[388,510],[408,509],[420,495],[424,483]],'crop':[300,440,480,610]},
102:{'x0':344,'x1':426,'y0':550,'y1':625,'curve':[[344,551],[355,570],[370,582],[391,584],[409,581],[420,570],[426,555]],'crop':[300,515,480,685]},
103:{'x0':344,'x1':429,'y0':585,'y1':677,'curve':[[344,592],[355,619],[370,637],[394,646],[413,644],[424,630],[429,607]],'crop':[300,565,480,735]},
}
parser=argparse.ArgumentParser();parser.add_argument('--package',action='store_true');args=parser.parse_args()

def png(a,p):Image.fromarray(a).save(p)
def runs(mask):
 rows=[]
 for y in np.flatnonzero(mask.any(1)):
  xs=np.flatnonzero(mask[y]);cuts=np.r_[0,np.flatnonzero(np.diff(xs)>1)+1,len(xs)]
  for s,e in zip(cuts[:-1],cuts[1:]):rows.append({'y':int(y),'x0':int(xs[s]),'x1':int(xs[e-1])})
 return rows

def fit(fid,base,own,look):
 c=controls[fid];xs=np.arange(c['x0'],c['x1']+1);ys=[]
 for x in xs:
  y=np.flatnonzero(~own[c['y0']:c['y1'],x])+c['y0']
  ys.append(float(y[-1]+1) if len(y) else float(c['y0']))
 oldedge=nd.gaussian_filter1d(np.asarray(ys),1.4,mode='nearest')
 points=np.array(c['curve'],float);edge=PchipInterpolator(points[:,0],points[:,1])(xs)
 donor=np.asarray(Image.open(A/f'raised-collar-donor-{90 if fid<96 else 102}.png').convert('RGBA'))
 # Sample only the unambiguous coral binding below the generated opening.
 # One cross-section is registered along the native authored curve, so image
 # color threshold noise cannot turn into a zigzag physical neckline.
 start=77 if fid<96 else 76
 profile=np.mean(donor[start:106,94:100,:3].astype(float),axis=1)
 profile=nd.gaussian_filter1d(profile,.35,axis=0)
 profile=profile/np.maximum(profile[-1],1)
 # Increase contrast of the generated double binding to match the existing
 # inked dress. This transforms cloth relief, not source anatomy or motion.
 profile=np.where(profile<1,profile**2.4,profile)
 after=base.copy();proposed=np.zeros(own.shape,bool);newcoverage=np.zeros(own.shape,bool)
 for j,x in enumerate(xs):
  top=int(np.floor(edge[j]));bottom=min(c['y1'],int(np.ceil(oldedge[j]+14)))
  if bottom<=top:continue
  for y in range(top,bottom):
   if source[fid][y,x,3]!=255:continue
   depth=y-edge[j];alpha=float(np.clip((depth+.5)/.8,0,1))
   # A genuine newly authored collar covers the source neck/mixed gray rim.
   # It is explicitly NOT an extraction or a skin recoloring operation.
   blend=max(0.,min(1.,(oldedge[j]+14-y)/8))
   end=float(np.clip(min(j,len(xs)-1-j)/5,0,1))
   weight=alpha*blend*end
   if weight<=0:continue
   # Match the unchanged dress body at the lower collar boundary. The donor
   # contributes collar relief only; none of its generated anatomy is pasted.
   basey=min(1055,int(np.ceil(oldedge[j]+15)))
   body=base[basey,x,:3].astype(float)
   at=np.clip(depth,0,len(profile)-1);lo=int(np.floor(at));hi=min(len(profile)-1,lo+1);ratio=np.clip(profile[lo]*(1-(at-lo))+profile[hi]*(at-lo),.45,1.3)
   if look=='wedding':ratio=np.repeat(np.mean(ratio),3)
   color=np.clip(body*ratio,0,255)
   after[y,x,:3]=np.rint(base[y,x,:3]*(1-weight)+color*weight).astype('uint8')
   proposed[y,x]=True;newcoverage[y,x]=not own[y,x]
 changed=np.any(after!=base,2);proposed &= changed;newcoverage &= changed
 hands=protected_mask({'protected':[r for r in regs[fid]['protected']if r['label']!='head']});head=protected_mask({'protected':[r for r in regs[fid]['protected']if r['label']=='head']})
 assert not(changed&hands).any();assert np.array_equal(after[:,:,3],base[:,:,3]);assert not(changed&~proposed).any()
 overlay=source[fid].copy();oc=newcoverage&head;old=proposed&own;outside=newcoverage&~head
 for mask,color in [(old,[0,220,80]),(oc,[255,0,180]),(outside,[255,215,0])]:overlay[mask,:3]=np.rint(overlay[mask,:3]*.25+np.array(color)*.75).astype('uint8')
 return after,newcoverage,proposed,overlay,{'frameId':fid,'controls':c,'newOpeningPolyline':[{'x':int(x),'y':round(float(y),3)}for x,y in zip(xs,edge)],'changedPixels':int(changed.sum()),'newClothingOcclusionPixels':int(newcoverage.sum()),'newInsideOldHeadProtectionPixels':int(oc.sum()),'newOutsideOldHeadProtectionPixels':int(outside.sum()),'newCoverageRuns':runs(newcoverage),'newHeadOverlapRuns':runs(oc),'changedRuns':runs(changed),'allAlphaExact':True,'handsExact':True,'outsideCollarRegionExact':True,'sourceVisibleNeckSkinNotClaimedExact':True,'sourceRgbaSha256':sha(source[fid].tobytes()),'beforeRgbaSha256':sha(base.tobytes()),'afterRgbaSha256':sha(after.tobytes())}

items=[];permissions={fid:np.zeros((1056,704),bool)for fid in controls}
for look,path in [('day','docs/kling-wardrobe/garments/female/coral-daydress-v9.zip'),('wedding','docs/core-look-release/female/assets/ivory-wedding-dress-v10.zip')]:
 meta,bank=m.read_bank((R/path).read_bytes());rows=[];images={};candidatebank={f:(p.copy(),o.copy())for f,(p,o)in bank.items()}
 for fid,c in controls.items():
  patch,own=bank[fid];before=source[fid].copy();before[own]=patch[own]
  after,new,mask,overlay,record=fit(fid,before,own,look);rows.append(record);permissions[fid] |= new
  newpatch=patch.copy();newpatch[mask]=after[mask];candidatebank[fid]=(newpatch,own|new);images[fid]=(before,after)
  np.savez_compressed(T/f'{look}-{fid}-patch.npz',patch=newpatch,ownership=own|new)
  for label,img in [('before',before),('after',after),('mask-overlay',overlay)]:png(img,T/f'{look}-{fid}-{label}.png')
  png(new.astype('uint8')*255,O/f'{look}-{fid}-new-occlusion.png')
  if fid in (90,102):
   board=Image.new('RGB',(180*4*3,170*3+30),'#eee9df');d=ImageDraw.Draw(board)
   for i,(label,img) in enumerate(zip(['Source','Current','NEW COLLAR STUDY','Occlusion: magenta=head'],[source[fid],before,after,overlay])):
    crop=Image.fromarray(img).crop(c['crop']);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop);board.paste(bg.convert('RGB').resize((540,510),Image.Resampling.NEAREST),(i*540,30));d.text((i*540+4,8),f'{look}{fid} {label}',fill='black')
   board.save(O/f'{look}-{fid}-source-current-collar-mask.png')
   full=Image.new('RGB',(1408,1088),'#eee9df');d=ImageDraw.Draw(full)
   for i,(label,img) in enumerate(zip(['Current','NEW collar / clothing covers lower neck'],[before,after])):
    bg=Image.new('RGBA',(704,1056),'#eee9df');bg.alpha_composite(Image.fromarray(img));full.paste(bg.convert('RGB'),(i*704,32));d.text((i*704+8,8),label,fill='black')
   full.save(O/f'{look}-{fid}-full-1x.png')
 def fullframe(fid):
  if fid in images:return images[fid]
  p,o=bank[fid];b=source[fid].copy();b[o]=p[o];return b,b
 for label,ids in [('takeoff',list(range(87,95))),('landing',list(range(98,106))),('late',list(range(108,113)))]:
  board=Image.new('RGB',(180*len(ids),190*2),'#eee9df');d=ImageDraw.Draw(board)
  for j,fid in enumerate(ids):
   n=regs[fid]['points']['neck'];box=(300,int(n['y'])-30,480,int(n['y'])+130)
   for row,img in enumerate(fullframe(fid)):
    crop=Image.fromarray(img).crop(box);bg=Image.new('RGBA',crop.size,'#eee9df');bg.alpha_composite(crop);board.paste(bg.convert('RGB'),(j*180,row*190+26));d.text((j*180+5,row*190+6),f'{fid} '+('before'if row==0 else'new collar'),fill='black')
  board.save(O/f'{look}-{label}-native-neighbors.png')
 for facing in ['right','left']:
  ids=manifest['animations']['jump']['frames'];gifframes=[]
  for fid in ids:
   board=Image.new('RGB',(704,552),'#eee9df');d=ImageDraw.Draw(board)
   for col,img in enumerate(fullframe(fid)):
    a=Image.fromarray(img)
    if facing=='left':a=a.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    bg=Image.new('RGBA',a.size,'#eee9df');bg.alpha_composite(a);board.paste(bg.convert('RGB').resize((352,528),Image.Resampling.LANCZOS),(col*352,24));d.text((col*352+5,5),f'{"Current"if col==0 else"New collar study"} / {fid}',fill='black')
   gifframes.append(board)
  strip=Image.new('RGB',(704,552*len(gifframes)))
  for i,img in enumerate(gifframes):strip.paste(img,(0,i*552))
  pal=strip.quantize(colors=256,method=Image.Quantize.MEDIANCUT);q=[im.quantize(palette=pal,dither=Image.Dither.NONE)for im in gifframes];fps=manifest['animations']['jump']['fps'];durations=[round((i+1)*100/fps)*10-round(i*100/fps)*10 for i in range(len(ids))]
  q[0].save(O/f'{look}-raised-collar-jump-{facing}.gif',save_all=True,append_images=q[1:],duration=durations,disposal=2,optimize=False)
 item={'look':look,'baseline':path,'baselineSha256':sha((R/path).read_bytes()),'frames':rows,'unchangedFrameCount':len(bank)-len(controls),'changedFrameIds':list(controls)}
 if args.package:
  gid='core-'+('coral'if look=='day'else'ivory')+'-raised-collar-v1';out=O.parent/'assets'/f'{gid}.zip'
  provenance=meta['provenance']+' Independent raised neckline clothing design. Generated collar relief is fitted only in recorded native89-92/99-103; it intentionally occludes a small lower-neck area, never reconstructs skin or changes face, source silhouettes, timing or registration. Exact reviewed new-coverage runs use female-core-collar-occlusion-v1, distinct from inherited source-cloth permissions. scripts/core-followup-neckline-raised.py; artwork/core-look-followup/neckline/raised-collar-study.json.'
  save_garment('female',gid,('Coral'if look=='day'else'Ivory')+' raised neckline','fullBody',regbytes,candidatebank,provenance,output=out,hand_reviews=meta.get('handProtectionReviews'))
  with zipfile.ZipFile(out)as z:files={n:z.read(n)for n in z.namelist()}
  packed=json.loads(files['manifest.json']);packed['version']=3;packed['necklinePermissionProfile']='female-core-collar-occlusion-v1';files['manifest.json']=(json.dumps(packed,separators=(',',':'))+'\n').encode()
  with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED)as z:
   for n,data in sorted(files.items()):info=zipfile.ZipInfo(n,(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;z.writestr(info,data)
  _,actual=m.read_bank(out.read_bytes())
  for fid in bank:
   assert np.array_equal(candidatebank[fid][0],actual[fid][0]);assert np.array_equal(candidatebank[fid][1],actual[fid][1])
  item['package']={'id':gid,'name':packed['name'],'path':str(out.relative_to(R)),'sha256':sha(out.read_bytes()),'bytes':out.stat().st_size}
 items.append(item)
profile={'format':'gathria-neckline-collar-occlusion','version':1,'id':'female-core-collar-occlusion-v1','inheritsClothProfile':'female-neckline-cloth-v2','reviewPurpose':'authored-collar-coverage','sourceSha256':sha(srcbytes),'registrationSha256':sha(regbytes),'frameWidth':704,'frameHeight':1056,'frames':[{'frameId':fid,'authoredOcclusionRuns':runs(mask)}for fid,mask in permissions.items()]}
(A/'female-core-collar-occlusion-v1.json').write_text(json.dumps(profile,ensure_ascii=False,indent=2)+'\n')
report={'format':'gathria-raised-collar-occlusion-study','version':1,'status':'PACKAGED_REVIEW_CANDIDATE'if args.package else'NEIGHBOR_REVIEW_ONLY_NOT_PACKAGED','sourceSha256':sha(srcbytes),'registrationSha256':sha(regbytes),'scriptModifiesRuntimeImplementation':False,'newRuntimeProfileRequired':True,'sourceRgbaChanged':False,'newClothingDesign':True,'method':'Generated raised coral binding contributes only normalized cloth relief. Native opening is an explicitly authored smooth raised scoop curve registered per pose, composited strictly in documented collar region. It intentionally covers lower-neck source pixels; not a claim that newly covered pixels are original clothing. Face/chin/outer silhouette and source action clocks remain outside these changes.','donorRawSha256':sha((A/'raised-collar-imagegen-raw.png').read_bytes()),'permissionProfileSha256':sha((A/'female-core-collar-occlusion-v1.json').read_bytes()),'items':items,'limits':['A separate new clothing design in nine difficult native jump poses; other existing shoulder strap remnants and late-jump thin gray edging remain.','New coverage intentionally intersects old head protection because it is a new higher collar. Old neckline-cloth permissions are inherited without edits; new coverage has a separately named purpose/profile.','Study GIFs here use offline exact patch replacement; production compositor/export acceptance must be recorded separately.']}
(A/'raised-collar-study.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps([(i['look'],[(r['frameId'],r['changedPixels'],r['newClothingOcclusionPixels'])for r in i['frames']])for i in items]))
