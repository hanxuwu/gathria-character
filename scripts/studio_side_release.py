"""Strict additive publication: new side bindings never alter historical registries."""
import hashlib,json,zipfile
from pathlib import Path
from wardrobe_collection_baseline import verify_preserved_collection
from studio_shoulder_release import verify_shoulder_release
from studio_cuff_release import verify_cuff_release
from studio_pose_release import verify_pose_release
from studio_seam_release import verify_seam_release
from studio_jaw_release import verify_jaw_release
from studio_detail_release import verify_detail_release
ROOT=Path(__file__).resolve().parents[1]
CATALOG=ROOT/'docs/kling-studio-side/catalog.json'
REGISTRY=ROOT/'artwork/kling-studio-side/accepted-additions.json'
PRESERVED={'file':'artwork/kling-studio-side/preserved-baseline.json','sha256':'d8c39c2dfd8270df3349c5ee9f7a2100571f6f4da0c73826158705624c2d6187','commit':'1cfb72b88d419a96ee684e3243ed3231f817f093','assetCount':201}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def build_release():
    catalog=json.loads(CATALOG.read_text());groups=catalog['groups'];assert len(groups)==4
    assets={};seen_presets=set()
    for group in groups:
        sex=group['character'];assert sex in ('male','female')
        assert group['collection'] in ('studio-day','studio-evening') and len(group['presets'])==8
        source=ROOT/f'docs/kling-side-workspace/assets/{sex}.source.zip'
        registration=ROOT/f'artwork/kling-side-expansion/templates/{sex}.registration.json'
        assert sha(source)==group['sourceSha256'] and sha(registration)==group['registrationSha256']
        reg=json.loads(registration.read_text())
        with zipfile.ZipFile(source)as z:source_m=json.loads(z.read('manifest.json'))
        frame_ids=[f['id']for f in source_m['frames']]
        for item in group['items']:
            path=ROOT/item['url'].lstrip('/');assert path.parent==ROOT/f'docs/kling-studio-side/assets/{sex}'
            with zipfile.ZipFile(path)as z:m=json.loads(z.read('manifest.json'))
            assert m['id']==item['id'] and m['slot']==item['slot']
            assert m['sourceSha256']==group['sourceSha256'] and m['registrationSha256']==group['registrationSha256']
            assert m['characterId']==reg['characterId'] and (m['frameWidth'],m['frameHeight'])==(512,768)
            assert [f['frameId']for f in m['frames']]==frame_ids
            item.update(sha256=sha(path),bytes=path.stat().st_size)
            row={k:m[k]for k in ['id','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight']}
            row.update(path=str(path.relative_to(ROOT)),sha256=item['sha256'],bytes=item['bytes'],frameIds=frame_ids,frameCount=len(frame_ids),sourcePath=str(source.relative_to(ROOT)),registrationPath=str(registration.relative_to(ROOT)),review='docs/kling-studio-side/README.md')
            if row['path']in assets:assert assets[row['path']]==row
            assets[row['path']]=row
        item_ids={i['id']for i in group['items']}
        for p in group['presets']:
            assert p['id']not in seen_presets;seen_presets.add(p['id'])
            assert set(p['selection'])=={'top','bottom','fullBody','shoes'}
            assert all(i is None or i in item_ids for i in p['selection'].values())
    assert len(assets)==35 and len(seen_presets)==32
    assert {slot:sum(a['slot']==slot for a in assets.values())for slot in ['top','bottom','fullBody','shoes']}=={'top':16,'bottom':2,'fullBody':16,'shoes':1}
    permissions=[{'path':p,'sha256':sha(ROOT/p)}for p in ['artwork/kling-studio-side/female-neckline-cloth-v1.json','artwork/kling-studio-side/female-hand-permissions.json']]
    registry={'format':'gathria-studio32-side-release','version':1,'preservedBaseline':PRESERVED,'immutablePermissionFiles':permissions,'additions':list(assets.values())}
    return catalog,registry

def verify_side_release(current):
    catalog,expected=build_release();actual=json.loads(REGISTRY.read_text())
    assert catalog==json.loads(CATALOG.read_text()),'Stale Studio side catalog hashes'
    assert actual==expected,'Reviewed side artwork or permission binding changed'
    old=verify_preserved_collection(ROOT,PRESERVED,current_assets=current)
    existing={r['path']for r in json.loads((ROOT/PRESERVED['file']).read_text())['assets']}
    assert not existing.intersection(r['path']for r in actual['additions'])
    for row in actual['additions']:
        assert row['path']in current
        for key in ('id','sha256','slot','characterId','sourceSha256','registrationSha256','frameWidth','frameHeight','frameIds','frameCount'):
            assert current[row['path']][key]==row[key],f'Stale side inventory {row["path"]}/{key}'
    return [
        *actual['additions'], *verify_shoulder_release(current), *verify_cuff_release(current),
        *verify_pose_release(current), *verify_seam_release(current), *verify_jaw_release(current),
        *verify_detail_release(current),
    ], old
