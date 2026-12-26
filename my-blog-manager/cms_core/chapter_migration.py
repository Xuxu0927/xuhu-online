"""Backed-up, repeat-safe migration of the existing communications note."""
import hashlib
import json
import re
import tarfile
from datetime import datetime, timezone
from pathlib import Path
import yaml
from .models import ChapterInput
from .storage import atomic_write, lock, read_json, recycle, write_json
from .server import serialize

OLD='communication-principles-complete'
digest=lambda data:hashlib.sha256(data).hexdigest()

def migrate_communications(root: Path,backups: Path,series_template=None):
    root=Path(root).resolve();backups=Path(backups).resolve()
    with lock(root):
        for folder in ['posts','chapters','uploads']:
            directory=root/folder
            if directory.is_symlink() or not directory.resolve().is_relative_to(root):raise ValueError('Unsafe content directory')
        original=root/'posts'/f'{OLD}.md';receipt=root/'.communications-chapters.json'
        if not original.exists():
            if receipt.exists():return {**read_json(receipt),'alreadyMigrated':True}
            raise ValueError('Original communication note is missing')
        raw=original.read_text(encoding='utf8');parts=raw.split('---',2)
        if len(parts)!=3 or not raw.startswith('---'):raise ValueError('Missing note metadata')
        metadata=yaml.safe_load(parts[1]);body=parts[2].lstrip('\n')
        headings=list(re.finditer(r'^# 第(\d{2})章 ([^\n]+)\n?',body,re.M))
        if [int(match[1]) for match in headings]!=list(range(1,14)) or body[:headings[0].start()].strip():raise ValueError('Expected 13 ordered chapter headings')
        groups=read_json(root/'series.json',[])
        matches=[item for item in groups if OLD in item['articleIds']]
        if not matches and series_template:
            group={**series_template,'articleIds':[OLD]}
            if any(item['id']==group['id'] for item in groups):raise ValueError('Local series already exists without original note')
            groups.append(group);matches=[group]
        if len(matches)!=1:raise ValueError('Expected one existing communications series')
        group=matches[0];chapters={};bodies=[]
        for index,heading in enumerate(headings):
            identifier=f'communication-principles-{index+1:02}'
            content=body[heading.start():headings[index+1].start() if index+1<len(headings) else len(body)]
            bodies.append(content)
            data=ChapterInput.model_validate({key:metadata[key] for key in ['date','tags','cover','mood','commentsEnabled'] if key in metadata}|{'id':identifier,'seriesId':group['id'],'type':'chapter','title':heading.group(0).strip()[2:],'content':content,'description':f'通信原理笔记 · {heading[2].strip()}'})
            target=root/'chapters'/f'{identifier}.md'
            if target.exists() or target.is_symlink():raise ValueError('Chapter collision: '+identifier)
            chapters[target]=serialize(data.model_dump())
        assert ''.join(bodies)==body
        images=set(re.findall(r'/uploads/(?:[\w-]+/[\w-]+/)?([a-f0-9]{32}\.(?:jpg|png|webp|gif))',body))
        for name in images:
            if not (root/'uploads'/name).is_file():raise ValueError('Missing image: '+name)
        order=[path.stem for path in chapters]
        group['articleIds']=[value for value in group['articleIds'] if value!=OLD]
        group['articleIds']=order+group['articleIds']
        redirects=read_json(root/'post-redirects.json',{});redirects[OLD]='/series/'+group['id']
        changed=[original,root/'series.json',root/'post-redirects.json',receipt,*chapters]
        before={path:(path.read_bytes() if path.exists() else None) for path in changed}
        protected={p.relative_to(root):digest(p.read_bytes()) for p in root.rglob('*') if p.is_file() and not p.is_symlink() and p not in changed and p.name!='.write.lock'}
        stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
        backups.mkdir(parents=True,exist_ok=True);backup=backups/f'pre-independent-chapters-{stamp}.tar.gz'
        with tarfile.open(backup,'w:gz') as saved:
            saved.add(root,arcname='runtime/content')
            secrets=root.parent/'secrets'
            if secrets.exists():saved.add(secrets,arcname='runtime/secrets')
        backup.chmod(0o600)
        result={'success':True,'chapters':13,'images':len(images),'seriesId':group['id'],'backup':str(backup),'sourceSha256':digest(original.read_bytes()),'protectedFiles':len(protected)}
        archived=None
        try:
            for path,content in chapters.items():atomic_write(path,content)
            write_json(root/'series.json',groups);write_json(root/'post-redirects.json',redirects)
            archived=recycle(root,original)
            assert all(digest((root/name).read_bytes())==sha for name,sha in protected.items())
            write_json(receipt,result)
        except Exception:
            for path,data in before.items():
                if data is None:path.unlink(missing_ok=True)
                else:atomic_write(path,data.decode('utf8'))
            if archived:archived.unlink(missing_ok=True)
            raise
        return result

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--root',type=Path,default=Path('/data/content'));parser.add_argument('--backups',type=Path,default=Path('/backups'));parser.add_argument('--series-template',type=Path)
    args=parser.parse_args()
    print(json.dumps(migrate_communications(args.root,args.backups,read_json(args.series_template) if args.series_template else None),ensure_ascii=False))
