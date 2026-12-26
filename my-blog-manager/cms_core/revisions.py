"""Private article snapshots. Restore to a draft, never replace a live document."""
from datetime import datetime, timezone, timedelta
import re
import shutil
import uuid
from .storage import write_json, read_json

TOKEN = re.compile(r'[0-9a-f]{32}')
def _records(media):
    folder = media._private('.article-revisions')
    for path in folder.glob('*/meta.json'):
        key = path.parent.name
        if TOKEN.fullmatch(key):
            yield read_json(media._bound(folder, key + '/meta.json'))

def records(media):
    return sorted(_records(media), key=lambda row: row['created'], reverse=True)

def _prune(media):
    cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    counts = {}
    for row in records(media):
        group = (row['type'],row['id'])
        if row['event']=='deleted':
            if row['created'] >= cutoff: continue
        else:
            counts[group] = counts.get(group,0) + 1
            if counts[group] <= 10: continue
        token = row['token']
        if TOKEN.fullmatch(token):
            shutil.rmtree(media._bound(media._private('.article-revisions'), token))

def remember(media, data, event):
    token = uuid.uuid4().hex
    folder = media._bound(media._private('.article-revisions'), token)
    folder.mkdir(parents=True)
    try:
        write_json(folder/'article.json', data)
        if event=='deleted':
            # Preserve only the deleted document's own images and their responsive variants.
            _,origins=media._scan()
            wanted={media._canonical(v,origins) for v in media._urls(data)}
            if wanted:
                _,inventory=media._snapshot()
                for key,item in inventory.items():
                    if key.startswith('trash:') or item['source']!='upload': continue
                    if not any('/uploads/'+n in wanted for n in item['_files']):continue
                    for name in item['_files']:
                        src=media._bound(media._private('uploads'),name)
                        assets=folder/'assets'
                        assets.mkdir(exist_ok=True)
                        shutil.copyfile(src,media._bound(assets,name))
        meta={k:data.get(k,'') for k in ['type','id','title','seriesId']}
        meta.update(token=token,created=datetime.now(timezone.utc).isoformat(),event=event)
        write_json(folder/'meta.json',meta)
    except Exception:
        shutil.rmtree(folder)
        raise
    _prune(media)
    return token

def get_version(media,token):
    if not TOKEN.fullmatch(token):return None
    folder=media._bound(media._private('.article-revisions'),token)
    return read_json(media._bound(folder,'article.json'))

def restore_draft(media,token,payload,target):
    if not TOKEN.fullmatch(token):raise ValueError('Invalid revision')
    assets=media._bound(media._private('.article-revisions'),token+'/assets')
    uploads=media._private('uploads')
    created=[]
    try:
        for path in assets.glob('*'):
            source=media._bound(assets,path.name)
            destination=media._bound(uploads,path.name)
            if destination.exists():
                if source.read_bytes()!=destination.read_bytes():raise ValueError('图片原地址已被占用')
                continue
            uploads.mkdir(exist_ok=True)
            with source.open('rb') as inp,destination.open('xb') as out:
                created.append(destination)
                shutil.copyfileobj(inp,out)
        write_json(target,payload)
    except Exception:
        for path in created:path.unlink(missing_ok=True)
        raise
