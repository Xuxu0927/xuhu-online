"""Private media inventory. URLs identify media; clients never supply file paths."""
import copy
from contextlib import nullcontext
import hashlib
import html
import os
import re
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

import yaml
from PIL import Image, ImageOps
from .storage import lock, read_json, write_json, recycle

IMAGE_EXTENSIONS={'.jpg','.jpeg','.png','.webp','.gif','.ico','.avif','.svg'}
ID=re.compile(r'^[a-f0-9]{32}$')
SCENERY=re.compile(r'^(scenery-[a-f0-9]{32})(?:-(640|960))?\.webp$')
RESPONSIVE=re.compile(r'^([a-f0-9]{32}-r\d+)(?:-(640|960))?\.webp$')
URLS=re.compile(r'(?:https?://|/)(?:[^\s<>"\'`\[\]()]+)',re.I)
LEGACY={
    '69c1e38ac1846.jpg':'avatar','69c1e38b4c370.jpg':'lake','69c26fe4acdb5.jpg':'mountains',
    '69c26fe4d9486.jpg':'river','69c1e38b346cb.jpg':'mountains','69c23dc278c78.jpg':'evening',
    '69c24230de927.jpg':'river','69c24230a5ff8.jpg':'mountains','69c24230d661d.jpg':'evening',
    '69cb69bb530d8.jpg':'lake',
}
CATEGORIES=('articles','series','moments','albums','site','music','friends','drafts','unused')
from .images import UPLOAD_DECODE_LOCK as DECODE_LOCK


def media_id(source, url):
    return hashlib.sha256((source+'\0'+url).encode()).hexdigest()[:32]


class MediaLibrary:
    def __init__(self, root, origins=(), manifest_path=None):
        self.root=Path(root).resolve()
        self.origins=set(origins)
        self.manifest=Path(manifest_path) if manifest_path else (Path('/app/media-builtins.json') if Path('/app/media-builtins.json').exists() else Path(__file__).resolve().parents[2]/'XHBlogs/data/media-builtins.json')
        self._dimensions={}
        self._list_cache=None

    def _private(self, name):
        return self._bound(self.root,name)

    def _bound(self, base, name):
        base=Path(base)
        if base.is_symlink() or not base.resolve().is_relative_to(self.root):
            raise ValueError('媒体目录不安全')
        path=base/name
        if path.is_symlink() or not path.resolve().is_relative_to(base.resolve()):
            raise ValueError('媒体路径不安全')
        # Reject symlinks in every ancestor, even links whose destination is inside root.
        for parent in path.parents:
            if parent==self.root:break
            if parent.is_symlink():raise ValueError('媒体目录不安全')
        return path

    def _metadata(self):
        value=read_json(self._private('.media.json'),{'items':{},'trash':{}})
        if not isinstance(value,dict) or not isinstance(value.get('items'),dict) or not isinstance(value.get('trash'),dict):
            raise ValueError('媒体索引损坏，请先修复')
        return value

    def _canonical(self, value, origins):
        value=html.unescape(value.strip())
        parsed=urlsplit(value)
        if parsed.scheme and parsed.scheme not in ('http','https'):return None
        if parsed.netloc=='bu.dusays.com' and parsed.path.rsplit('/',1)[-1] in LEGACY:
            return '/images/site/'+LEGACY[parsed.path.rsplit('/',1)[-1]]+'.webp'
        if parsed.netloc and (parsed.scheme+'://'+parsed.netloc) not in origins:
            return value.split('#',1)[0]
        path=unquote(parsed.path)
        if '\\' in path or '..' in path.split('/') or not path.startswith('/'):return None
        classified=re.fullmatch(r'/uploads/(?:articles|about|chapters)/[\w-]{1,120}/([a-f0-9]{32}(?:-r\d+(?:-(?:640|960))?)?\.(?:jpg|png|webp|gif))',path)
        if classified:return '/uploads/'+classified[1]
        return path

    def _urls(self, value, image_field=False):
        if isinstance(value,dict):
            for key,child in value.items():
                if key in ('lyric','lyrics'):continue
                yield from self._urls(child,key.lower() in {'cover','avatar','avatarurl','faviconurl','defaultpostcover','photowallimage','bgimages','images','image','thumbnail','photos'} or image_field)
        elif isinstance(value,list):
            for child in value:yield from self._urls(child,image_field)
        elif isinstance(value,str):
            for match in URLS.finditer(value):
                candidate=match.group().rstrip('.,;')
                if Path(urlsplit(candidate).path).suffix.lower() in IMAGE_EXTENSIONS or (image_field and candidate.startswith(('http://','https://','/uploads/','/images/'))):
                    yield candidate

    def _scan(self):
        refs={}; site=read_json(self._private('site.json'),{})
        if not isinstance(site,dict):raise ValueError('网站配置无法扫描')
        origins=set(self.origins)
        configured=site.get('siteUrl','')
        if isinstance(configured,str):
            parsed=urlsplit(configured)
            if parsed.scheme in ('http','https') and parsed.netloc:origins.add(parsed.scheme+'://'+parsed.netloc)

        def add(value, category, identifier, label, section):
            ref={'category':category,'id':str(identifier),'label':str(label),'section':section}
            for url in set(self._urls(value)):
                canonical=self._canonical(url,origins)
                if canonical and ref not in refs.setdefault(canonical,[]):refs[canonical].append(ref)

        for folder,category,section in [('posts','articles','articles'),('moments','moments','moments'),('chatters','moments','moments')]:
            directory=self._private(folder)
            for path in sorted(directory.glob('*.md')):
                path=self._bound(directory,path.name)
                raw=path.read_text(encoding='utf8'); metadata={}
                if raw.startswith('---'):
                    parts=raw.split('---',2)
                    if len(parts)!=3:raise ValueError('内容头部无法扫描')
                    metadata=yaml.safe_load(parts[1]) or {}
                    if not isinstance(metadata,dict):raise ValueError('内容头部无法扫描')
                add(raw,category,path.stem,metadata.get('title',path.stem),section)
        about=self._private('about.md')
        chapters=self._private('chapters')
        for path in sorted(chapters.glob('*.md')):
            raw=self._bound(chapters,path.name).read_text(encoding='utf8')
            metadata=yaml.safe_load(raw.split('---',2)[1]) if raw.startswith('---') else {}
            add(raw,'series',metadata.get('seriesId',path.stem),metadata.get('title',path.stem),'series')
        if about.exists():add(about.read_text(encoding='utf8'),'articles','about','关于','about')
        drafts=self._private('drafts')
        for path in sorted(drafts.glob('*.json')):
            data=read_json(self._bound(drafts,path.name))
            if not isinstance(data,dict):raise ValueError('草稿无法扫描')
            if data.get('type')=='chapter':add(data,'series',data.get('seriesId',''),data.get('title',path.stem),'series')
            else:add(data,'drafts',data.get('id',path.stem),data.get('title',path.stem),'drafts')
        for key,value in site.items():
            if key=='uploadedMusic' and isinstance(value,list):
                for track in value:
                    if isinstance(track,dict):add(track,'music',track.get('id',''),'音乐封面 · '+str(track.get('title','')),'music')
                continue
            category='music' if key=='uploadedMusic' else 'site'
            add({key:value},category,key,'音乐封面' if category=='music' else '网站配置 · '+key,'music' if category=='music' else 'settings')
        for collection,category in [('albums','albums'),('friends','friends'),('projects','site'),('series','site')]:
            data=read_json(self._private(collection+'.json'),[])
            if not isinstance(data,list):raise ValueError('集合无法扫描')
            for record in data:
                if not isinstance(record,dict):raise ValueError('集合无法扫描')
                add(record,category,record.get('id',collection),record.get('title',record.get('name',collection)),collection)
        return refs,origins

    def _size(self,path):
        stat=path.stat(); key=(str(path),stat.st_size,stat.st_mtime_ns)
        if key not in self._dimensions:
            try:
                with Image.open(path) as image: dimensions=(image.width,image.height)
            except (OSError,ValueError,Image.DecompressionBombError):dimensions=(None,None)
            if len(self._dimensions)>10000:self._dimensions.clear()
            self._dimensions[key]=dimensions
        return (*self._dimensions[key],stat.st_size)

    def _inventory(self,metadata,refs):
        items={}; aliases={}; uploads=self._private('uploads'); groups={}
        for path in sorted(uploads.glob('*')):
            if path.suffix.lower() not in IMAGE_EXTENSIONS or path.is_symlink() or not path.is_file():continue
            path=self._bound(uploads,path.name); match=SCENERY.fullmatch(path.name) or RESPONSIVE.fullmatch(path.name)
            main=(match[1]+'.webp') if match and (uploads/(match[1]+'.webp')).exists() else path.name
            groups.setdefault(main,[]).append(path.name)
        for main,files in groups.items():
            url='/uploads/'+main; identifier=media_id('upload',url)
            width,height,size=self._size(self._bound(uploads,main))
            items[identifier]={'id':identifier,'source':'upload','url':url,'name':main,'width':width,'height':height,'size':sum(self._bound(uploads,n).stat().st_size for n in files),'thumbnail':f'/api/media/{identifier}/preview','_files':files}
            for name in files:aliases['/uploads/'+name]=url
        builtins=read_json(self.manifest,[])
        if not isinstance(builtins,list):raise ValueError('内置媒体清单损坏')
        for entry in builtins:
            url=entry['url']; identifier=media_id('builtin',url)
            items[identifier]={'id':identifier,'source':'builtin','url':url,'name':entry.get('name',url.rsplit('/',1)[-1]),'width':entry.get('width'),'height':entry.get('height'),'size':entry.get('size'),'thumbnail':entry.get('thumbnail',url),'_variants':entry.get('files',[url])}
            for name in entry.get('files',[url]):aliases[name]=url
        # Trash aliases matter as much as active aliases when deciding whether purge is safe.
        for record in metadata['trash'].values():
            for name in record['files']:aliases['/uploads/'+name]=record['item']['url']
        canonical_refs={}
        for url,values in refs.items():
            canonical=aliases.get(url,url)
            for ref in values:
                if ref not in canonical_refs.setdefault(canonical,[]):canonical_refs[canonical].append(ref)
            if url.startswith(('http://','https://')):
                identifier=media_id('external',url)
                items[identifier]={'id':identifier,'source':'external','url':url,'name':urlsplit(url).path.rsplit('/',1)[-1] or '外部图片','width':None,'height':None,'size':None,'thumbnail':url}
        for identifier,record in metadata['trash'].items():
            item=copy.deepcopy(record['item']);item['recycledAt']=record['recycledAt'];item['_files']=record['files'];items['trash:'+identifier]=item
        for item in items.values():
            custom=metadata['items'].get(item['id'],{})
            item['name']=custom.get('name',item['name']);item['tags']=custom.get('tags',[])
            item['refs']=canonical_refs.get(item['url'],[]);item['used']=bool(item['refs'])
            item['categories']=sorted({r['category'] for r in item['refs']}) if item['used'] else ['unused']
        return items

    def _snapshot(self):
        metadata=self._metadata();refs,_=self._scan()
        return metadata,self._inventory(metadata,refs)

    def _scan_stamp(self):
        # Short-lived cache also invalidates immediately when any live source changes.
        paths=[self._private(name) for name in ('site.json','albums.json','friends.json','projects.json','series.json','about.md','.media.json')]
        paths.append(self.manifest)
        for folder in ('posts','chapters','moments','chatters','drafts','uploads'):
            directory=self._private(folder);paths.append(directory)
            paths.extend(sorted(directory.glob('*')))
        stamp=[]
        for path in paths:
            if path.is_symlink():raise ValueError('内容路径不安全')
            try:stat=path.stat();stamp.append((str(path),stat.st_mtime_ns,stat.st_size))
            except FileNotFoundError:stamp.append((str(path),None,None))
        return tuple(stamp)

    def list(self,view='active',category='all',q='',page=1,page_size=24):
        with lock(self.root):
            stamp=self._scan_stamp();now=time.monotonic()
            if self._list_cache and self._list_cache[0]==stamp and now-self._list_cache[1]<2:
                inventory=self._list_cache[2]
            else:
                _,inventory=self._snapshot()
                self._list_cache=(stamp,now,inventory)
            items=[item for key,item in inventory.items() if key.startswith('trash:')==(view=='trash')]
        counts={c:sum(c in x['categories'] for x in items) for c in CATEGORIES}
        counts['all']=len(items)
        query=q.casefold().strip()
        items=[x for x in items if (category=='all' or category in x['categories']) and (not query or query in (' '.join([x['name'],x['url'],*x['tags']])).casefold())]
        items.sort(key=lambda x:(x.get('recycledAt',''),{'upload':0,'builtin':1,'external':2}[x['source']],x['url']),reverse=view=='trash')
        total=len(items)
        return {'success':True,'data':[self._public(x) for x in items[(page-1)*page_size:page*page_size]],'total':total,'page':page,'pageSize':page_size,'categories':counts}

    @staticmethod
    def _public(item):return {key:value for key,value in item.items() if not key.startswith('_')}

    def update(self,identifier,name,tags):
        if not ID.fullmatch(identifier) or not isinstance(name,str) or len(name)>200 or len(tags)>20 or any(not isinstance(t,str) or len(t)>40 for t in tags):raise ValueError('媒体名称或标签无效')
        with lock(self.root):
            metadata,inventory=self._snapshot()
            if identifier not in inventory and 'trash:'+identifier not in inventory:raise ValueError('图片不存在')
            metadata['items'][identifier]={'name':name.strip(),'tags':list(dict.fromkeys(t.strip() for t in tags if t.strip()))}
            write_json(self._private('.media.json'),metadata)
        return {'success':True}

    def remove_article(self,path,identifier,section,locked=False):
        deleted=0;warnings=[]
        with (nullcontext() if locked else lock(self.root)):
            if not path.exists():return {'success':True,'deletedImages':0,'warnings':[]}
            _,inventory=self._snapshot()
            candidates=[key for key,item in inventory.items() if item['source']=='upload' and not key.startswith('trash:') and any(ref['section']==section and ref['id']==identifier for ref in item['refs'])]
            recycle(self.root,path)
            for key in candidates:
                try:
                    _,current=self._snapshot()
                    if key not in current or current[key]['refs']:continue
                    self._action('recycle',key)
                    self._action('purge',key)
                    deleted+=1
                except (ValueError,OSError,TypeError,KeyError,yaml.YAMLError):
                    warnings.append('部分图片清理失败，请在图库中检查')
        return {'success':True,'deletedImages':deleted,'warnings':list(dict.fromkeys(warnings))}

    def actions(self,action,ids):
        results=[]
        with lock(self.root):
            for identifier in ids:
                try:
                    if not ID.fullmatch(identifier):raise ValueError('媒体标识无效')
                    self._action(action,identifier)
                    results.append({'id':identifier,'success':True,'message':'操作完成'})
                except (ValueError,OSError,TypeError,KeyError,yaml.YAMLError) as error:
                    results.append({'id':identifier,'success':False,'message':str(error) if isinstance(error,ValueError) else '内容扫描或文件操作失败，未完成操作'})
        return {'success':all(x['success'] for x in results),'results':results}

    def _action(self,action,identifier):
        metadata,inventory=self._snapshot()
        key=('trash:' if action in ('restore','purge') else '')+identifier
        if key not in inventory:raise ValueError('图片不存在或状态已改变')
        item=inventory[key]
        if action=='removeAlbum':
            albums=read_json(self._private('albums.json'),[]);_,origins=self._scan()
            # Match responsive variants as well as canonical main URLs.
            variants={item['url'],*item.get('_variants',[]),*('/uploads/'+n for n in item.get('_files',[]))}
            for album in albums:
                album['photos']=[p for p in album.get('photos',[]) if self._canonical(p.get('url',''),origins) not in variants]
                if self._canonical(album.get('cover',''),origins) in variants:album['cover']=album['photos'][0]['url'] if album['photos'] else ''
            write_json(self._private('albums.json'),albums);return
        if item['source']!='upload':raise ValueError('只有上传文件可以回收或永久删除')
        if action in ('recycle','purge') and item['refs']:raise ValueError('图片仍被内容使用，请先移除引用')
        if action not in ('recycle','restore','purge'):raise ValueError('不支持的媒体操作')
        uploads=self._private('uploads');trash=self._private('.media-trash');trash.mkdir(exist_ok=True)
        index_path=self._private('scenery-index.json');old_index=read_json(index_path,{})
        index=copy.deepcopy(old_index);moves=[];purge_dir=None
        if not isinstance(index,dict):raise ValueError('图片摘要索引损坏')
        if action=='recycle':
            group=self._bound(trash,identifier)
            if group.exists():raise ValueError('回收记录冲突，请先修复')
            group.mkdir()
            pairs=[(self._bound(uploads,n),self._bound(group,n)) for n in item['_files']]
            digests={k:v for k,v in index.items() if v==item['url']}
            index={k:v for k,v in index.items() if v!=item['url']}
            metadata['trash'][identifier]={'item':self._public(item),'files':item['_files'],'digests':digests,'recycledAt':datetime.now(timezone.utc).isoformat()}
        else:
            record=metadata['trash'][identifier];group=self._bound(trash,identifier)
            if action=='restore':
                pairs=[(self._bound(group,n),self._bound(uploads,n)) for n in record['files']]
                if any(dst.exists() for _,dst in pairs):raise ValueError('原地址已有文件，恢复不会覆盖它')
                # Reuploads can legitimately own the same digest; retain that active mapping.
                for digest,url in record.get('digests',{}).items():index.setdefault(digest,url)
            else:
                purge_dir=self._bound(trash,'.purge-'+uuid.uuid4().hex);purge_dir.mkdir()
                pairs=[(self._bound(group,n),self._bound(purge_dir,n)) for n in record['files']]
            metadata['trash'].pop(identifier)
        try:
            for src,dst in pairs:
                if not src.is_file():raise ValueError('图片组不完整，无法操作')
                dst.parent.mkdir(exist_ok=True)
                os.replace(src,dst);moves.append((src,dst))
            write_json(index_path,index)
            write_json(self._private('.media.json'),metadata)
        except Exception:
            for src,dst in reversed(moves):
                if dst.exists():os.replace(dst,src)
            if index!=old_index:write_json(index_path,old_index)
            # Atomic metadata write leaves the old record intact on failure.
            if action=='recycle' and group.exists() and not any(group.iterdir()):group.rmdir()
            if purge_dir and purge_dir.exists() and not any(purge_dir.iterdir()):purge_dir.rmdir()
            raise
        if action!='recycle' and group.exists() and not any(group.iterdir()):group.rmdir()
        if purge_dir:
            # Commit first. A failed cleanup leaves only private, unlisted purge debris.
            for _,path in moves:
                try:path.unlink()
                except OSError:pass
            if not any(purge_dir.iterdir()):purge_dir.rmdir()
            cache=self._private('.media-previews')
            for cached in cache.glob(identifier+'-*.webp'):
                self._bound(cache,cached.name).unlink()

    def preview(self,identifier):
        if not ID.fullmatch(identifier):raise ValueError('媒体标识无效')
        with lock(self.root):
            metadata=self._metadata();inventory=self._inventory(metadata,{})
            item=inventory.get(identifier) or inventory.get('trash:'+identifier)
            if not item or item['source']!='upload':raise ValueError('此图片不提供私有缩略图')
            names=item['_files'];name=next((n for n in names if n.endswith('-640.webp')),item['url'].rsplit('/',1)[-1])
            base=self._bound(self._private('.media-trash'),identifier) if 'recycledAt' in item else self._private('uploads')
            source=self._bound(base,name);stat=source.stat()
            cache=self._private('.media-previews');cache.mkdir(exist_ok=True)
            token=hashlib.sha256((identifier+str(stat.st_mtime_ns)+str(stat.st_size)).encode()).hexdigest()
            destination=self._bound(cache,identifier+'-'+token+'.webp')
            if destination.exists():return destination
            with DECODE_LOCK:
                with Image.open(source) as image:
                    if image.format not in ('JPEG','PNG','WEBP','GIF') or image.width*image.height>16_000_000:raise ValueError('图片超过预览处理上限')
                    if image.format=='JPEG':image.draft('RGB',(480,480))
                    image.thumbnail((480,480),Image.Resampling.LANCZOS)
                    preview=ImageOps.exif_transpose(image).convert('RGB')
                    temporary=self._bound(cache,'.preview-'+uuid.uuid4().hex)
                    try:
                        preview.save(temporary,'WEBP',quality=75)
                        os.replace(temporary,destination)
                    finally:
                        if temporary.exists():temporary.unlink()
            return destination
