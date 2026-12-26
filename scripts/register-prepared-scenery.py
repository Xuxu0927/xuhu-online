"""Copy prepared photo derivatives and merge only the background album.

Local: python scripts/register-prepared-scenery.py
Cloud: python scripts/register-prepared-scenery.py --content /opt/xhblogs/runtime/content
       --register-only (after uploading static photos and data/backgrounds.json)
"""
from pathlib import Path
import argparse
import json
import shutil
import sys

repo=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(repo/'my-blog-manager'))
from cms_core.images import merge_background_album
from cms_core.storage import lock, read_json, write_json

parser=argparse.ArgumentParser()
parser.add_argument('--content',type=Path,default=repo/'runtime/content')
parser.add_argument('--register-only',action='store_true')
parser.add_argument('--prepared',type=Path,default=repo/'.backups/scenery-prepared')
args=parser.parse_args()
registry=repo/'XHBlogs/data/backgrounds.json'
if not args.register_only:
    prepared=args.prepared
    manifest=json.loads((prepared/'manifest.json').read_text(encoding='utf8'))
    destination=repo/'XHBlogs/public/images/backgrounds';destination.mkdir(parents=True,exist_ok=True)
    photos=[]
    for index,photo in enumerate(manifest['photos'],1):
        for file in photo['files']:shutil.copy2(prepared/file['name'],destination/file['name'])
        photos.append({'url':'/images/backgrounds/'+photo['files'][0]['name'],'caption':f'北欧风景 {index:03d}'})
    photos.extend({'url':f'/images/site/{name}.webp','caption':caption} for name,caption in [('lake','湖光'),('mountains','山色'),('river','河流'),('evening','夜景')])
    registry.write_text(json.dumps(photos,ensure_ascii=False,indent=2),encoding='utf8')
    hashes={photo['sha256']:'/images/backgrounds/'+photo['files'][0]['name'] for photo in manifest['photos']}
    (registry.parent/'background-hashes.json').write_text(json.dumps(hashes,indent=2),encoding='utf8')
photos=json.loads(registry.read_text(encoding='utf8'))
added=merge_background_album(args.content,photos)
with lock(args.content):
    hashes=read_json(args.content/'scenery-index.json',{})
    hashes.update(json.loads((registry.parent/'background-hashes.json').read_text(encoding='utf8')))
    write_json(args.content/'scenery-index.json',hashes)
print(json.dumps({'backgrounds':len(photos),'added':added},ensure_ascii=False))
