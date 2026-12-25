#!/usr/bin/env python3
"""Retain a compact, auditable copy of already reviewed native prototypes."""
import argparse, hashlib, json, shutil
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'artwork/kling-studio-32/male-evening/source'
DOCS=ROOT/'docs/kling-studio-32/male-evening'
TEMP=Path('/tmp/studio32-male-evening/prepared')

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--approved-a',required=True)
    parser.add_argument('--approved-b',required=True)
    args=parser.parse_args()
    records=[]
    for board,run in [('a',args.approved_a),('b',args.approved_b)]:
        definition=SOURCE/f'donors-{board}.json'
        for gid in json.loads(definition.read_text())['items']:
            source=TEMP/run/gid
            audit=json.loads((source/'audit.json').read_text())
            assert audit['donorDefinitions']['sha256']==sha(definition)
            target=DOCS/'review'/gid;target.mkdir(parents=True,exist_ok=True)
            approved=DOCS/'approved';approved.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(source/'audit.json',approved/f'{gid}.json')
            copies=[]
            for filename in ['contact.jpg','native-0.png','native-86.png']:
                shutil.copyfile(source/filename,target/filename)
                assert (source/filename).read_bytes()==(target/filename).read_bytes()
                copies.append({'file':str((target/filename).relative_to(ROOT)),'sha256':sha(target/filename)})
            records.append({'id':gid,'approvedRun':run,'auditFile':str((approved/f'{gid}.json').relative_to(ROOT)),'auditSha256':sha(approved/f'{gid}.json'),'retainedNativeAndContact':copies})
        donor_review=TEMP/f'board-{board}-donor-review.png'
        shutil.copyfile(donor_review,DOCS/donor_review.name)
    report={'version':1,'group':'male-evening','scope':'Approved native prototype evidence, retained without re-encoding. See root visual approval and prototype-to-full-proof.json for release verification.','items':records}
    target=DOCS/'approved-prototypes.json'
    target.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps({'file':str(target.relative_to(ROOT)),'sha256':sha(target),'items':len(records)}))

if __name__=='__main__':main()
