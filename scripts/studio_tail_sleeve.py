"""Shorten the reviewed second-jump far cuff using only original source pixels."""
import json
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from kling_side_authoring import runtime_polygon_mask

ROOT = Path(__file__).resolve().parents[1]
CONTROLS = ROOT/'artwork/kling-studio-detail-fit/tail-sleeve.json'
recipe = json.loads(CONTROLS.read_text())
YY, XX = np.indices((768,512))


def initialize(ctx, reference_bank):
    global CTX, MASKS
    assert ctx.source_sha256 == recipe['sourceSha256']
    assert ctx.registration_sha256 == recipe['registrationSha256']
    assert set(map(int,recipe['controls'])) == set(recipe['frameScope'])
    CTX, MASKS = ctx, {}
    reviews = reference_bank.manifest.get('handProtectionReviews',[])
    for fid in recipe['frameScope']:
        protected = np.zeros((768,512),bool)
        for region in ctx.registered[fid]['protected']:
            review = next((r for r in reviews if r['frameId']==fid and r['label']==region['label']),None)
            assert review is None or region['label'] != 'head'
            protected |= runtime_polygon_mask(review['polygon'] if review else region['polygon'])
        protected &= ctx.frames[fid][:,:,3] > 0
        raw_tank = ctx.masks(fid)['top']
        tank = raw_tank | nd.binary_fill_holes(nd.binary_closing(raw_tank,iterations=2))
        MASKS[fid] = protected,tank


def repair(fid, patch, own):
    result, ownership = patch.copy(),own.copy()
    empty = np.zeros(own.shape,bool)
    metrics = {'frameId':fid,'changedPixels':0,'releasedOwnership':0,'addedOwnership':0,
               'protectedChangedPixels':0,'sourceTankChangedPixels':0,'boundaryBlendPixels':0,
               'retainedInteriorRgbaExact':True,'outsideScopeExact':True,'cuffMaterialPixels':0}
    if fid not in MASKS:
        return result,ownership,empty,metrics
    source = CTX.frames[fid]
    neck = CTX.registered[fid]['points']['neck']
    c = recipe['controls'][str(fid)]
    cap = np.asarray(c['cap'],float)
    c0,c1 = np.asarray(c['cuff'],float)
    line = c1-c0
    normal = np.array([-line[1],line[0]])/np.linalg.norm(line)
    if (cap-(c0+c1)/2)@normal < 0:
        normal = -normal
    signed = (XX-c0[0])*normal[0]+(YY-c0[1])*normal[1]
    protected,tank = MASKS[fid]
    roi = ((XX>neck['x']+15)&(XX>=min(c0[0],c1[0])-8)&
           (XX<max(c0[0],c1[0])+45)&(YY>=min(c0[1],c1[1])-c.get('upperMargin',15))&
           (YY<max(c0[1],c1[1])+20))
    eligible = roi&own&~tank&~protected
    distal = eligible&(signed<0)
    outward = 0.0
    if c['strength']<1 and distal.any():
        outward = float(np.quantile(-signed[distal],recipe['endpointCoverageQuantile']))*(1-c['strength'])
        signed += outward
    coverage = np.clip(signed+.5,0,1)
    released = eligible&(coverage==0)
    edge = eligible&(coverage>0)&(coverage<1)
    # Relocate the existing cuff stripe before shortening it. Every source
    # contribution is normalized by original ownership; no skin, padding or
    # outside-garment RGB can enter the sampled material.
    tangent = line/np.linalg.norm(line)
    along = (XX-c0[0])*tangent[0]+(YY-c0[1])*tangent[1]
    bins = np.arange(-20,int(np.ceil(np.linalg.norm(line)))+21)
    depths = np.full(len(bins),np.inf)
    candidate = eligible&(along>=bins[0])&(along<=bins[-1])
    indices = np.rint(along[candidate]).astype(int)-bins[0]
    np.minimum.at(depths,indices,signed[candidate])
    valid_bins = np.isfinite(depths)
    texture = np.zeros(own.shape,bool)
    if valid_bins.any():
        depths = np.interp(bins,bins[valid_bins],depths[valid_bins])
        depths = nd.median_filter(depths,size=3)
        old_edge = np.interp(along.ravel(),bins,depths).reshape(own.shape)
        band = recipe['cuffMaterialBandPixels']
        # Keep the outer authored trim at native width; compress only the
        # adjacent plain material while returning smoothly to retained cloth.
        edge_band = recipe['cuffEdgeBandPixels']
        fraction = np.clip((band-signed)/(band-edge_band),0,1)
        shift = np.minimum(old_edge,0)*fraction
        sx,sy = XX+normal[0]*shift,YY+normal[1]*shift
        weights = nd.map_coordinates(own.astype(float),[sy,sx],order=1,mode='constant',cval=0)
        sampled = np.stack([nd.map_coordinates(patch[:,:,channel].astype(float)*own,[sy,sx],order=1,mode='constant',cval=0) for channel in range(3)],axis=2)
        sampled = np.divide(sampled,weights[:,:,None],out=np.zeros_like(sampled),where=weights[:,:,None]>0)
        texture = (eligible&~released&(signed<band)&(old_edge<-1)&(weights>.5)&
                   (along>=0)&(along<=np.linalg.norm(line)))
        amount = np.clip((band-signed)/3,0,1)*texture
        result[:,:,:3] = np.rint(patch[:,:,:3]*(1-amount[:,:,None])+sampled*amount[:,:,None]).clip(0,255).astype(np.uint8)
    # Straight-alpha output of a one-pixel premultiplied source/cloth mixture.
    # At either endpoint this is exactly existing cloth or exact native source.
    if edge.any():
        w = coverage[edge,None]
        cloth_alpha = result[edge,3:4].astype(float)/255
        source_alpha = source[edge,3:4].astype(float)/255
        alpha = cloth_alpha*w+source_alpha*(1-w)
        premul = result[edge,:3]*cloth_alpha*w+source[edge,:3]*source_alpha*(1-w)
        rgb = np.divide(premul,alpha,out=np.zeros_like(premul),where=alpha>0)
        result[edge,:3] = np.rint(rgb).clip(0,255).astype(np.uint8)
        result[edge,3] = np.rint(alpha[:,0]*255).clip(0,255).astype(np.uint8)
    ownership[released] = False
    result[released] = 0
    changed = np.any(result!=patch,axis=2)|(ownership!=own)
    assert not(changed&~eligible).any()
    assert not(changed&protected).any() and not(changed&tank).any()
    assert np.array_equal(result[~changed],patch[~changed])
    assert np.array_equal(result[ownership&~edge&~texture],patch[ownership&~edge&~texture])
    assert not result[~ownership].any() and not(ownership&~own).any()
    metrics.update(changedPixels=int(changed.sum()),releasedOwnership=int(released.sum()),
                   boundaryBlendPixels=int(edge.sum()),endpointOutwardPixels=outward,
                   cuffControls=[c0.tolist(),c1.tolist()],strength=c['strength'],cuffMaterialPixels=int(texture.sum()))
    return result,ownership,changed,metrics
