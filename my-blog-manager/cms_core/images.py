"""Bounded photo normalization and a shared background album."""
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import tempfile
import zipfile
import uuid
import threading
from PIL import Image, ImageOps
from .storage import lock, read_json, write_json

MAX_IMPORT_BYTES=24*1024*1024
MAX_IMAGE_BYTES=8*1024*1024
MAX_EXPANDED_BYTES=64*1024*1024
MAX_ENTRIES=80
SUPPORTED={'.jpg','.jpeg','.png','.webp'}
UPLOAD_DECODE_LOCK=threading.Semaphore(1)

def save_upload(root: Path, data: bytes):
    """Write one upload and its bounded variants; the width marker promises srcset files."""
    if len(data)>8_000_000:raise ValueError('Image exceeds 8 MB')
    with UPLOAD_DECODE_LOCK:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ('JPEG','PNG','WEBP','GIF') or probe.width*probe.height>16_000_000:
                raise ValueError('Invalid image')
            kind=probe.format
            probe.verify()
        identifier=uuid.uuid4().hex
        with Image.open(io.BytesIO(data)) as image:
            if kind=='GIF' or getattr(image,'is_animated',False):
                extension={'JPEG':'.jpg','PNG':'.png','WEBP':'.webp','GIF':'.gif'}[kind]
                files={identifier+extension:data}
                name=identifier+extension
            else:
                image.thumbnail((1920,1920),Image.Resampling.LANCZOS)
                image=ImageOps.exif_transpose(image)
                image=image.convert('RGBA' if image.mode in ('RGBA','LA') or 'transparency' in image.info else 'RGB')
                name=f'{identifier}-r{image.width}.webp';files={}
                for width in (640,960,image.width):
                    if width>image.width:continue
                    preview=image.copy()
                    if width<image.width:preview=preview.resize((width,max(1,round(image.height*width/image.width))),Image.Resampling.LANCZOS)
                    output=io.BytesIO();preview.save(output,'WEBP',quality=80,method=4)
                    filename=name if width==image.width else name[:-5]+f'-{width}.webp'
                    files[filename]=output.getvalue()
    with lock(root):
        uploads=root/'uploads';uploads.mkdir(parents=True,exist_ok=True)
        written=[]
        try:
            for filename,content in files.items():
                destination=uploads/filename;written.append(destination);destination.write_bytes(content)
        except Exception:
            for destination in written:destination.unlink(missing_ok=True)
            raise
    return name

def normalize_image(data: bytes):
    with UPLOAD_DECODE_LOCK:
        yield from _normalize_image(data)

def _normalize_image(data: bytes):
    if len(data)>MAX_IMAGE_BYTES: raise ValueError('单张图片不能超过 8 MB，请先在本地压缩')
    with Image.open(io.BytesIO(data)) as image:
        if image.format not in ('JPEG','PNG','WEBP') or image.width*image.height>16_000_000:
            raise ValueError('图片格式或尺寸超限，请先在本地压缩')
        image.verify()
    with Image.open(io.BytesIO(data)) as image:
        image.thumbnail((1920,1920),Image.Resampling.LANCZOS)
        normalized=ImageOps.exif_transpose(image).convert('RGB')
        for edge,quality,suffix in [(1920,82,''),(960,78,'-960'),(640,75,'-640')]:
            preview=normalized.copy();preview.thumbnail((edge,edge),Image.Resampling.LANCZOS)
            output=io.BytesIO();preview.save(output,'WEBP',quality=quality,method=4)
            yield suffix,output.getvalue()

def merge_background_album(root: Path, photos: list[dict]):
    with lock(root):
        return _merge_background_album(root,photos)

def _merge_background_album(root: Path, photos: list[dict]):
    albums=read_json(root/'albums.json',[])
    background=next((item for item in albums if item.get('id')=='backgrounds'),None)
    if background is None:
        background={'id':'backgrounds','title':'背景','description':'','cover':'','date':'2026-10-13','photos':[]}
        albums.append(background)
    existing={item['url'] for item in background.get('photos',[])}
    added=[photo for photo in photos if photo['url'] not in existing and not existing.add(photo['url'])]
    if len(background.get('photos',[]))+len(added)>5000: raise ValueError('背景图库已达到 5000 张上限')
    background.setdefault('photos',[]).extend(added)
    if not background.get('cover') and background['photos']:background['cover']=background['photos'][0]['url']
    write_json(root/'albums.json',albums)
    return len(added)

def save_photo(root: Path, data: bytes):
    with lock(root):
        return _save_photo(root,data)

def _save_photo(root: Path, data: bytes):
    digest=hashlib.sha256(data).hexdigest()
    cached=read_json(root/'scenery-index.json',{}).get(digest)
    if cached:return {'url':cached,'caption':'背景照片'}
    identifier='scenery-'+digest[:32]
    upload=root/'uploads';upload.mkdir(parents=True,exist_ok=True)
    for suffix,content in normalize_image(data):
        destination=upload/(identifier+suffix+'.webp')
        if destination.exists():continue
        descriptor,temporary=tempfile.mkstemp(prefix='.photo-',dir=upload)
        try:
            with os.fdopen(descriptor,'wb') as output:output.write(content)
            os.replace(temporary,destination)
        finally:
            if os.path.exists(temporary):os.unlink(temporary)
    return {'url':f'/uploads/{identifier}.webp','caption':'背景照片'}

def import_scenery(root: Path, data: bytes, filename: str):
    # Keep new image files and their album references in the same content transaction.
    with lock(root):
        return _import_scenery(root,data,filename)

def _import_scenery(root: Path, data: bytes, filename: str):
    if len(data)>MAX_IMPORT_BYTES:raise ValueError('一次导入不能超过 24 MB，大素材包请在本地处理')
    photos=[];errors=[]
    def consume(name,content):
        try:photos.append(_save_photo(root,content))
        except (ValueError,OSError,SyntaxError,Image.DecompressionBombError):
            errors.append({'name':name,'message':'图片无效或超过处理上限'})
    if filename.lower().endswith('.zip'):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                entries=archive.infolist()
                if len(entries)>MAX_ENTRIES or sum(item.file_size for item in entries)>MAX_EXPANDED_BYTES:
                    raise ValueError('ZIP 展开体积或文件数量超限，请分批导入')
                for entry in entries:
                    name=PurePosixPath(entry.filename.replace('\\','/'))
                    if entry.is_dir() or '__MACOSX' in name.parts or name.suffix.lower() not in SUPPORTED:continue
                    if name.is_absolute() or '..' in name.parts or ':' in str(name) or entry.flag_bits&1 or entry.file_size>MAX_IMAGE_BYTES:
                        errors.append({'name':entry.filename,'message':'跳过不安全、加密或过大的条目'});continue
                    try:
                        with archive.open(entry) as stream:content=stream.read(MAX_IMAGE_BYTES+1)
                        consume(entry.filename,content)
                    except (zipfile.BadZipFile,RuntimeError,OSError):
                        errors.append({'name':entry.filename,'message':'无法读取 ZIP 条目'})
        except zipfile.BadZipFile:raise ValueError('ZIP 文件无法读取') from None
    else:consume(filename,data)
    unique=list({photo['url']:photo for photo in photos}.values())
    added=_merge_background_album(root,unique) if unique else 0
    return {'success':True,'added':added,'photos':unique,'errors':errors}
