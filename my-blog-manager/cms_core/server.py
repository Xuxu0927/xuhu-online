"""Server-only CMS. No Git shell, arbitrary sync, or desktop dependencies."""
import io
import secrets
import base64
import hashlib
import threading
from urllib.parse import quote
import os
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
import yaml
from PIL import Image, UnidentifiedImageError
from fastapi import FastAPI, Request, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel, Field, ValidationError
from .auth import COOKIE, verify_origin, require_admin, verify_password, create_session, hash_password
from .security import client_ip, audit, second_factor, verify_totp
from .models import ArticleInput, ChapterInput, MomentInput, OperationBatch, READING_SIZE_KEYS, validate_config, validate_collection
from .series_membership import MembershipInput, move_membership
from . import revisions
from .storage import safe_path, read_json, write_json, atomic_write, recycle, lock
from .audio import audio_extension, MAX_AUDIO_BYTES, MAX_REQUEST_BYTES, embedded_cover
from .images import import_scenery, MAX_IMPORT_BYTES, save_upload
from .media import MediaLibrary, ID, CATEGORIES
from typing import Literal
from fastapi import Query
from fastapi.responses import FileResponse

PUBLIC_KEYS = {'title','faviconUrl','authorName','bio','navTitle','navSuffix','navAfter','avatarUrl','useGradient','themeColors','bgImages','defaultPostCover','photoWallImage','cloudMusicIds','uploadedMusic','social','counts','chatterTitle','chatterDescription','danmakuList','giscusConfig','buildDate','footerBadges','icpConfig','friendLinkApplyFormat','enableLevelSystem','enableEffects','siteUrl'}
PUBLIC_KEYS.update({'commentPages','seriesTitle'})
PUBLIC_KEYS.add('defaultFont')
PUBLIC_KEYS.update(READING_SIZE_KEYS)
PUBLIC_KEYS.update({'postsTitle','momentsTitle','projectsTitle','musicTitle','galleryTitle','friendsTitle','aboutTitle','archivesTitle','aboutIntroLabel','aboutActivityLabel','friendApplyTitle','friendApplyDescription'})

def document(path: Path, kind: str):
    raw=path.read_text(encoding='utf8'); metadata={}; body=raw
    if raw.startswith('---'):
        parts=raw.split('---',2)
        if len(parts)==3:
            metadata=yaml.safe_load(parts[1]) or {}; body=parts[2].lstrip('\n')
    return {**metadata,'id':path.stem,'type':kind,'content':body,'commentsEnabled':metadata.get('commentsEnabled',True)} if kind in ('post','about','chapter') else {**metadata,'id':path.stem,'type':kind,'content':body}

def serialize(data: dict):
    return '---\n'+yaml.safe_dump({k:v for k,v in data.items() if k not in ['content','type']},allow_unicode=True,sort_keys=False)+'---\n\n'+data['content']

def create_app(content_root: Path | None=None, secrets_root: Path | None=None, admin_origin: str | None=None):
    app=FastAPI(title='Xuhu Personal Site CMS',docs_url=None,redoc_url=None,openapi_url=None)
    runtime=Path(__file__).resolve().parents[2]/'runtime'
    app.state.content=Path(content_root or os.environ.get('CONTENT_ROOT',runtime/'content')).resolve()
    app.state.secrets=Path(secrets_root or os.environ.get('SECRETS_ROOT',runtime/'secrets')).resolve()
    app.state.admin_origin=admin_origin or os.environ.get('ADMIN_ORIGIN','http://localhost:18081')
    app.state.login_lock=threading.Lock()
    app.state.login_attempts={}; root=app.state.content; root.mkdir(parents=True,exist_ok=True)
    media=MediaLibrary(root,origins=[app.state.admin_origin,os.environ.get('SITE_ORIGIN','')])
    app.state.media=media

    @app.middleware('http')
    async def boundary(request: Request, call_next):
        from fastapi.responses import JSONResponse
        if request.method in ['POST','PUT','DELETE','PATCH'] and request.url.path.startswith('/api/') and not request.url.path.startswith('/api/gpu-agent/'):
            try: verify_origin(request)
            except HTTPException as error: return JSONResponse({'detail':error.detail},status_code=error.status_code)
        try: length=int(request.headers.get('content-length','0') or '0')
        except ValueError: return JSONResponse({'detail':'Invalid length'},status_code=400)
        if length<0: return JSONResponse({'detail':'Invalid length'},status_code=400)
        if length>MAX_REQUEST_BYTES: return JSONResponse({'detail':'Request too large'},status_code=413)
        if request.method in ['POST','PUT','DELETE','PATCH']:
            # Bound chunked requests as well as clients providing Content-Length.
            chunks=[]; received=0
            async for chunk in request.stream():
                received+=len(chunk)
                if received>MAX_REQUEST_BYTES: return JSONResponse({'detail':'Request too large'},status_code=413)
                chunks.append(chunk)
            request._body=b''.join(chunks)
        response = await call_next(request)
        if request.method == 'DELETE' and request.url.path.startswith('/api/'):
            audit(app.state.secrets, 'delete', str(response.status_code), client_ip(request))
        return response

    @app.get('/health')
    def health(): return {'status':'ok'}

    class Credentials(BaseModel):
        username: str=Field(max_length=100)
        password: str=Field(max_length=1000)
        code: str=Field(default='',max_length=128)

    @app.post('/api/auth/login')
    def login(payload: Credentials, request: Request):
        admin=read_json(app.state.secrets/'admin.json')
        if not admin: raise HTTPException(503,'Administrator initialization required')
        source=client_ip(request)
        with app.state.login_lock:
            now=time.time()
            attempts={key:[t for t in values if t>now-900] for key,values in app.state.login_attempts.items()}
            attempts={key:values for key,values in attempts.items() if values}
            if len(attempts.get(source,[]))>=10 or (source not in attempts and len(attempts)>=4096):
                audit(app.state.secrets,'login','limited',source)
                raise HTTPException(429,'Too many login attempts; try again later')
            # Reserve before password verification so parallel requests cannot bypass the limit.
            attempts.setdefault(source,[]).append(now)
            app.state.login_attempts=attempts
        with lock(app.state.secrets):
            admin=read_json(app.state.secrets/'admin.json')
            valid=verify_password(payload.password,admin['password'])
            if payload.username!=admin['username'] or not valid or not second_factor(admin,payload.code):
                audit(app.state.secrets,'login','failure',source)
                raise HTTPException(401,'Incorrect credentials or verification code')
            write_json(app.state.secrets/'admin.json',admin)
        with app.state.login_lock:
            app.state.login_attempts.pop(source,None)
        audit(app.state.secrets,'login','success',source)
        from fastapi.responses import JSONResponse
        response=JSONResponse({'success':True})
        response.set_cookie(COOKIE,create_session(app.state.secrets),httponly=True,samesite='strict',secure=app.state.admin_origin.startswith('https://'),max_age=43200,path='/')
        return response

    @app.get('/api/auth/session')
    def session(user=Depends(require_admin)): return {'success':True,'username':user,'totpEnabled':bool(read_json(app.state.secrets/'admin.json').get('totpSecret'))}

    @app.post('/api/auth/logout')
    def logout(request: Request,user=Depends(require_admin)):
        with lock(app.state.secrets):
            sessions=read_json(app.state.secrets/'sessions.json',{})
            sessions.pop(request.cookies.get(COOKIE,'').split('.')[0],None)
            write_json(app.state.secrets/'sessions.json',sessions)
        from fastapi.responses import JSONResponse
        response=JSONResponse({'success':True}); response.delete_cookie(COOKIE); return response

    class PasswordChange(BaseModel):
        currentPassword: str=Field(max_length=1000)
        newPassword: str | None=Field(default=None,min_length=12,max_length=1000)
        newUsername: str | None=Field(default=None,min_length=1,max_length=100)

    @app.post('/api/auth/password')
    def password_change(payload: PasswordChange,user=Depends(require_admin)):
        with lock(app.state.secrets):
            admin=read_json(app.state.secrets/'admin.json')
            if not verify_password(payload.currentPassword,admin['password']):
                audit(app.state.secrets,'account_change','failure')
                raise HTTPException(401,'Incorrect current password')
            if payload.newUsername is not None:
                username=payload.newUsername.strip()
                if not username or any(ord(c)<32 for c in username): raise HTTPException(422,'Invalid username')
                admin['username']=username
            if payload.newPassword is not None: admin['password']=hash_password(payload.newPassword)
            if payload.newUsername is None and payload.newPassword is None: raise HTTPException(422,'No account changes supplied')
            write_json(app.state.secrets/'admin.json',admin)
            write_json(app.state.secrets/'sessions.json',{})
        audit(app.state.secrets,'account_change','success')
        return {'success':True}

    class FactorChange(BaseModel):
        currentPassword: str=Field(default='',max_length=1000)
        code: str=Field(default='',max_length=128)

    @app.post('/api/auth/totp/enroll')
    def enroll_factor(payload: FactorChange,user=Depends(require_admin)):
        with lock(app.state.secrets):
            admin=read_json(app.state.secrets/'admin.json')
            if not verify_password(payload.currentPassword,admin['password']): raise HTTPException(401,'Incorrect current password')
            if admin.get('totpSecret'): raise HTTPException(409,'Authenticator already enabled')
            secret=base64.b32encode(secrets.token_bytes(20)).decode()
            admin['totpPending']={'secret':secret,'expires':time.time()+600,'attempts':0}
            write_json(app.state.secrets/'admin.json',admin)
        return {'secret':secret,'uri':'otpauth://totp/'+quote('Xuhu:'+user,safe='')+'?secret='+secret+'&issuer=Xuhu'}

    @app.post('/api/auth/totp/confirm')
    def confirm_factor(payload: FactorChange,user=Depends(require_admin)):
        with lock(app.state.secrets):
            admin=read_json(app.state.secrets/'admin.json'); pending=admin.get('totpPending',{})
            counter=verify_totp(pending.get('secret',''),payload.code) if pending.get('expires',0)>time.time() and pending.get('attempts',0)<10 else None
            if counter is None:
                if pending:
                    pending['attempts']=pending.get('attempts',0)+1
                    write_json(app.state.secrets/'admin.json',admin)
                raise HTTPException(400,'Invalid or expired verification code; restart setup if needed')
            codes=[secrets.token_hex(8) for _ in range(10)]
            admin.update(totpSecret=pending['secret'],totpLast=counter,recoveryCodes=[hashlib.sha256(code.encode()).hexdigest() for code in codes])
            admin.pop('totpPending',None)
            write_json(app.state.secrets/'admin.json',admin)
            write_json(app.state.secrets/'sessions.json',{})
        audit(app.state.secrets,'totp_enable','success')
        return {'success':True,'recoveryCodes':codes}

    @app.post('/api/auth/totp/disable')
    def disable_factor(payload: FactorChange,user=Depends(require_admin)):
        with lock(app.state.secrets):
            admin=read_json(app.state.secrets/'admin.json')
            if not verify_password(payload.currentPassword,admin['password']) or not second_factor(admin,payload.code): raise HTTPException(401,'Incorrect credentials or verification code')
            for key in ('totpSecret','totpPending','totpLast','recoveryCodes'): admin.pop(key,None)
            write_json(app.state.secrets/'admin.json',admin)
            write_json(app.state.secrets/'sessions.json',{})
        audit(app.state.secrets,'totp_disable','success')
        return {'success':True}

    @app.get('/api/config')
    def config(user=Depends(require_admin)): return {'success':True,'data':{key:value for key,value in read_json(root/'site.json',{}).items() if key in PUBLIC_KEYS}}

    @app.put('/api/config')
    def update_config(payload: dict,user=Depends(require_admin)):
        if set(payload)-PUBLIC_KEYS: raise HTTPException(422,'Unknown or secret config field')
        try: validate_config(payload)
        except (ValueError,ValidationError,TypeError): raise HTTPException(422,'Invalid setting types or unsafe values') from None
        for key in ['bgImages','themeColors','cloudMusicIds','danmakuList','footerBadges']:
            if key in payload and not isinstance(payload[key],list): raise HTTPException(422,f'{key} must be an array')
        if 'themeColors' in payload and not payload['themeColors']: raise HTTPException(422,'At least one theme color is required')

        with lock(root):
            current=read_json(root/'site.json',{}); current.update(payload); write_json(root/'site.json',current)
        return {'success':True}

    @app.patch('/api/config')
    def patch_page_comments(payload: dict,user=Depends(require_admin)):
        if set(payload)!={'commentPages'}:raise HTTPException(422,'Only page comment settings can be patched')
        try:validate_config(payload)
        except (ValueError,ValidationError,TypeError):raise HTTPException(422,'Invalid page comment settings') from None
        with lock(root):
            current=read_json(root/'site.json',{})
            current['commentPages']={**current.get('commentPages',{}),**payload['commentPages']}
            write_json(root/'site.json',current)
        return {'success':True}

    def collection_name(name):
        if name not in ['albums','friends','projects','series']: raise HTTPException(404,'Unknown collection')

    @app.get('/api/collections/{name}')
    def get_collection(name: str,user=Depends(require_admin)):
        collection_name(name); return {'success':True,'data':read_json(root/f'{name}.json',[])}

    @app.put('/api/collections/{name}')
    def put_collection(name: str,payload: list[dict],user=Depends(require_admin)):
        collection_name(name)
        if len(payload)>2000: raise HTTPException(422,'Collection too large')
        try: normalized=validate_collection(name,payload)
        except (ValueError,ValidationError):raise HTTPException(422,'Invalid collection structure or URL') from None
        with lock(root):
            if name=='series':
                owners={p.stem:document(p,'chapter').get('seriesId') for p in (root/'chapters').glob('*.md')}
                groups={item['id']:item for item in normalized}
                if any(owner not in groups or identifier not in groups[owner]['articleIds'] for identifier,owner in owners.items()):raise HTTPException(422,'请先在专栏内删除章节，再删除专栏；调整顺序不能移除章节')
                if any(owners.get(identifier)!=item['id'] for item in normalized for identifier in item['articleIds']):raise HTTPException(422,'只能排列本专栏已发布的章节，不能收录普通文章')
                if any(data.get('type')=='chapter' and data.get('seriesId') not in groups for p in (root/'drafts').glob('*.json') if (data:=read_json(p,{}))):raise HTTPException(422,'请先删除专栏内的章节草稿')
            write_json(root/f'{name}.json',normalized)
        return {'success':True}

    @app.get('/api/drafts')
    def drafts(type: str='post',seriesId: str='',summary: bool=False,user=Depends(require_admin)):
        kinds=['chapter'] if type=='chapter' else ['post','about']
        rows=[]
        with lock(root):
            for path in sorted((root/'drafts').glob('*.json')):
                row=read_json(path)
                if row.get('type','post') not in kinds:continue
                if type=='chapter' and seriesId and row.get('seriesId')!=seriesId:continue
                if summary:
                    row.pop('content',None)
                    row['hasDraft']=True
                    row['version']=editor_version(row['id'],row.get('type','post'))
                rows.append(row)
        return {'success':True,'data':rows}

    def draft_path(identifier: str,kind: str):
        if kind not in ['post','about','chapter']:raise ValueError('Invalid draft type')
        safe_path(root,'drafts',identifier,'.json')
        path=safe_path(root,'drafts',kind+'-'+identifier,'.json')
        legacy=safe_path(root,'drafts',identifier,'.json')
        if not path.exists() and legacy.exists() and read_json(legacy).get('type','post')==kind:return legacy
        return path

    def editor_version(identifier,kind):
        # Read the two files under the same write lock used for saving and publishing.
        files=(article_path(identifier,kind),draft_path(identifier,kind))
        stamps=[hashlib.sha256(p.read_bytes()).hexdigest() if p.is_file() else '-' for p in files]
        if stamps==['-','-']:return 'new'
        return hashlib.sha256(':'.join(stamps).encode()).hexdigest()

    def listed(row,summary):
        if summary:
            # Imported Markdown may have no tags or a null YAML field.
            if not isinstance(row.get('tags'),list):
                row['tags']=[row['tags']] if isinstance(row.get('tags'),str) and row['tags'].strip() else []
            row.pop('content',None)
            row['hasDraft']=draft_path(row['id'],row['type']).is_file()
        return row

    @app.post('/api/drafts')
    def save_draft(payload: ArticleInput|ChapterInput,user=Depends(require_admin)):
        with lock(root):
            check_article_owner(payload)
            if payload.type=='chapter':check_chapter(payload)
            if payload.expectedVersion is not None and payload.expectedVersion!=editor_version(payload.id,payload.type):
                raise HTTPException(409,'草稿或发布稿已在其他窗口更新，请另存副本后查看最新版本。')
            write_json(draft_path(payload.id,payload.type),payload.model_dump(exclude_none=True))
            return {'success':True,'id':payload.id,'version':editor_version(payload.id,payload.type)}

    @app.get('/api/drafts/{identifier}')
    def get_draft(identifier: str,type: str='post',editor: bool=False,user=Depends(require_admin)):
        if editor:
            with lock(root):
                try: path=draft_path(identifier,type)
                except ValueError:raise HTTPException(422,'Invalid ID') from None
                published=article_path(identifier,type)
                draft=read_json(path)
                live=document(published,type) if published.is_file() else None
                if not draft and not live:raise HTTPException(404,'稿件已删除或移至其他栏目，请刷新列表。')
                return {'success':True,'data':draft or live,'hasDraft':bool(draft),
                        'published':live if draft else None,'version':editor_version(identifier,type)}
        try: data=read_json(draft_path(identifier,type))
        except ValueError: raise HTTPException(422,'Invalid ID') from None
        if data is None: raise HTTPException(404,'Draft not found')
        return {'success':True,'data':data}

    @app.delete('/api/drafts/{identifier}')
    def delete_draft(identifier: str,type: str='post',expectedVersion: str|None=None,user=Depends(require_admin)):
        try: path=draft_path(identifier,type)
        except ValueError: raise HTTPException(422,'Invalid ID') from None
        with lock(root):
            if expectedVersion is not None and expectedVersion!=editor_version(identifier,type):
                raise HTTPException(409,'草稿已更新，请刷新后确认再删除。')
            if path.exists(): recycle(root,path)
        return {'success':True}

    @app.get('/api/articles')
    def articles(summary: bool=False,user=Depends(require_admin)):
        data=[]
        for folder,kind in [('posts','post')]: data.extend(listed(document(p,kind),summary) for p in (root/folder).glob('*.md'))
        if (root/'about.md').exists(): data.append(listed(document(root/'about.md','about'),summary))
        return {'success':True,'data':data}

    def article_path(identifier,kind):
        if kind not in ['post','about','chapter']: raise HTTPException(422,'Invalid type')
        if kind=='about': return root/'about.md'
        try: return safe_path(root,'chapters' if kind=='chapter' else 'posts',identifier,'.md')
        except ValueError: raise HTTPException(422,'Invalid ID') from None

    def check_chapter(data):
        groups=read_json(root/'series.json',[])
        if not any(item['id']==data.seriesId for item in groups):raise HTTPException(422,'请先保存所属专栏')
        for path in [article_path(data.id,'chapter'),draft_path(data.id,'chapter')]:
            if path.exists():
                existing=read_json(path) if path.suffix=='.json' else document(path,'chapter')
                if existing.get('seriesId')!=data.seriesId:raise HTTPException(422,'章节已属于另一个专栏')
        return groups

    def check_article_owner(data):
        if data.type in ('post','chapter'):
            opposite=article_path(data.id,'chapter' if data.type=='post' else 'post')
            if opposite.exists():raise HTTPException(409,'文章归属已变更，请刷新后重新编辑')

    @app.post('/api/series-membership')
    def series_membership(payload: MembershipInput,user=Depends(require_admin)):
        try:return move_membership(root,payload,document,serialize)
        except (ValueError,ValidationError):raise HTTPException(422,'Invalid article or draft data') from None

    @app.get('/api/chapters')
    def chapters(seriesId: str='',summary: bool=False,user=Depends(require_admin)):
        values=[listed(document(p,'chapter'),summary) for p in sorted((root/'chapters').glob('*.md'))]
        return {'success':True,'data':[item for item in values if not seriesId or item.get('seriesId')==seriesId]}

    @app.get('/api/chapters/{identifier}')
    def chapter(identifier: str,seriesId: str='',user=Depends(require_admin)):
        path=article_path(identifier,'chapter')
        if not path.exists():raise HTTPException(404,'Chapter not found')
        data=document(path,'chapter')
        if seriesId and data.get('seriesId')!=seriesId:raise HTTPException(404,'Chapter not found')
        return {'success':True,'data':data}

    @app.delete('/api/chapters/{identifier}')
    def delete_chapter(identifier: str,seriesId: str='',user=Depends(require_admin)):
        with lock(root):
            data=chapter(identifier,seriesId)['data']
            revisions.remember(media,data,'deleted')
            result=media.remove_article(article_path(identifier,'chapter'),data['seriesId'],'series',locked=True)
            groups=read_json(root/'series.json',[])
            for item in groups:item['articleIds']=[value for value in item['articleIds'] if value!=identifier]
            write_json(root/'series.json',groups)
            return result

    @app.get('/api/articles/{identifier}')
    def article(identifier: str,type: str='post',user=Depends(require_admin)):
        if type=='chapter':raise HTTPException(422,'Use chapter management')
        path=article_path(identifier,type)
        if not path.exists(): raise HTTPException(404,'Article not found')
        return {'success':True,'data':document(path,type)}

    @app.delete('/api/articles/{identifier}')
    def delete_article(identifier: str,type: str='post',user=Depends(require_admin)):
        if type=='chapter':raise HTTPException(422,'Use chapter management')
        path=article_path(identifier,type)
        with lock(root):
            if path.exists():revisions.remember(media,document(path,type),'deleted')
            return media.remove_article(path,identifier,'about' if type=='about' else 'articles',locked=True)

    @app.get('/api/insights')
    def insights(user=Depends(require_admin)):
        import shutil
        disk=shutil.disk_usage(root)
        summary=read_json(Path('/backups/site-insights.json'),{})
        return {'success':True,'data':{**summary,'diskTotal':disk.total,'diskFree':disk.free}}

    @app.get('/api/revisions')
    def history(user=Depends(require_admin)):
        with lock(root):return {'success':True,'data':revisions.records(media)}

    @app.get('/api/revisions/{token}')
    def preview_revision(token: str,user=Depends(require_admin)):
        with lock(root):
            data=revisions.get_version(media,token)
            if data is None:raise HTTPException(404,'记录不存在')
            return {'success':True,'data':data}

    @app.post('/api/revisions/{token}')
    def recover_revision(token: str,user=Depends(require_admin)):
        with lock(root):
            data=revisions.get_version(media,token)
            if data is None:raise HTTPException(404,'记录不存在')
            model=ChapterInput if data.get('type')=='chapter' else ArticleInput
            # Old Markdown may carry additional front matter from the original importer.
            try: value=model.model_validate({k:v for k,v in data.items() if k in model.model_fields})
            except ValidationError:raise HTTPException(422,'旧版本格式不兼容，请打开预览复制正文') from None
            check_article_owner(value)
            if value.type=='chapter':check_chapter(value)
            target=draft_path(value.id,value.type)
            if target.exists():raise HTTPException(409,'已有同名草稿，请先处理以免覆盖')
            try:revisions.restore_draft(media,token,value.model_dump(exclude_none=True),target)
            except ValueError as e:raise HTTPException(409,str(e)) from None
            return {'success':True,'data':value.model_dump(exclude_none=True)}

    @app.post('/api/operations')
    def operations(payload: OperationBatch,user=Depends(require_admin)):
        results=[]
        with lock(root):
            completed=read_json(root/'.operations.json',{})
            for operation in payload.operations:
                try:
                    data=(ChapterInput if operation.payload.get('type')=='chapter' else ArticleInput).model_validate(operation.payload)
                    if data.id!=operation.resourceId: raise ValueError('Resource ID mismatch')
                    check_article_owner(data)
                    groups=check_chapter(data) if data.type=='chapter' else None
                    if operation.operationId not in completed:
                        if operation.expectedVersion is not None and operation.expectedVersion!=editor_version(data.id,data.type):
                            results.append({'operationId':operation.operationId,'success':False,'conflict':True,'message':'其他窗口已更新稿件，请先另存副本。'})
                            continue
                        value=data.model_dump(exclude_none=True)
                        if not value['date']: value['date']=datetime.now(timezone.utc).isoformat()
                        if groups is not None:
                            for item in groups:
                                if item['id']==data.seriesId and data.id not in item['articleIds']:item['articleIds'].append(data.id)
                            groups=validate_collection('series',groups)
                        destination=article_path(data.id,data.type)
                        previous=destination.read_bytes() if destination.exists() else None
                        if previous is not None and previous!=serialize(value).encode('utf8'):
                            revisions.remember(media,document(destination,data.type),'version')
                        atomic_write(destination,serialize(value))
                        if groups is not None:
                            try:write_json(root/'series.json',groups)
                            except OSError:
                                if previous is None:destination.unlink(missing_ok=True)
                                else:atomic_write(destination,previous.decode('utf8'))
                                raise
                        completed[operation.operationId]=data.id; write_json(root/'.operations.json',completed)
                        current_draft=draft_path(data.id,data.type)
                        if current_draft.exists() and (operation.expectedVersion is not None or read_json(current_draft)==data.model_dump(exclude_none=True)):recycle(root,current_draft)
                    results.append({'operationId':operation.operationId,'success':True,'id':data.id,'type':data.type,'seriesId':getattr(data,'seriesId',None)})
                except (ValueError,ValidationError,HTTPException):
                    results.append({'operationId':operation.operationId,'success':False,'message':'Invalid content; operation was not published'})
        return {'success':all(r['success'] for r in results),'results':results}

    @app.get('/api/moments')
    def moments(user=Depends(require_admin)): return {'success':True,'data':[document(p,'moment') for p in (root/'moments').glob('*.md')]}

    @app.post('/api/moments')
    def save_moment(payload: MomentInput,user=Depends(require_admin)):
        value=payload.model_dump()
        if not value['date']: value['date']=datetime.now(timezone.utc).isoformat()
        with lock(root): atomic_write(safe_path(root,'moments',payload.id,'.md'),serialize(value))
        return {'success':True}

    @app.delete('/api/moments/{identifier}')
    def delete_moment(identifier: str,user=Depends(require_admin)):
        try: path=safe_path(root,'moments',identifier,'.md')
        except ValueError: raise HTTPException(422,'Invalid ID') from None
        with lock(root):
            if path.exists(): recycle(root,path)
        return {'success':True}

    @app.post('/api/uploads')
    async def upload(file: UploadFile=File(...),category: Literal['articles','about','chapters']|None=None,owner: str='',user=Depends(require_admin)):
        if category:
            try: ArticleInput.bounded_id(owner)
            except ValueError:raise HTTPException(422,'Invalid image owner') from None
        data=await file.read(8_000_001)
        if len(data)>8_000_000: raise HTTPException(413,'Image exceeds 8 MB')
        from starlette.concurrency import run_in_threadpool
        try: filename=await run_in_threadpool(save_upload,root,data)
        except (UnidentifiedImageError,ValueError,OSError,SyntaxError,Image.DecompressionBombError): raise HTTPException(422,'Invalid image') from None
        url=f'/uploads/{filename}'
        if category:url=f'/uploads/{category}/{owner}/{filename}'
        return {'success':True,'url':url}

    @app.post('/api/uploads/scenery')
    async def upload_scenery(file: UploadFile=File(...),user=Depends(require_admin)):
        from starlette.concurrency import run_in_threadpool
        data=await file.read(MAX_IMPORT_BYTES+1)
        if len(data)>MAX_IMPORT_BYTES:raise HTTPException(413,'一次导入不能超过 24 MB')
        try:return await run_in_threadpool(import_scenery,root,data,file.filename or 'photo')
        except (ValueError,Image.DecompressionBombError) as error:raise HTTPException(422,str(error)) from None

    @app.post('/api/uploads/audio')
    async def upload_audio(file: UploadFile=File(...),user=Depends(require_admin)):
        data=await file.read(MAX_AUDIO_BYTES+1)
        if len(data)>MAX_AUDIO_BYTES: raise HTTPException(413,'Audio exceeds 30 MiB')
        try: extension=audio_extension(data)
        except ValueError: raise HTTPException(422,'Invalid audio; use MP3, WAV, OGG, M4A or FLAC') from None
        identifier=uuid.uuid4().hex; path=safe_path(root,'uploads',identifier,extension)
        path.parent.mkdir(parents=True,exist_ok=True); path.write_bytes(data)
        cover_url=''
        cover=embedded_cover(data,extension)
        if cover:
            cover_id=uuid.uuid4().hex; cover_path=safe_path(root,'uploads',cover_id,'.webp')
            cover_path.write_bytes(cover);cover_url=f'/uploads/{cover_id}.webp'
        return {'success':True,'url':f'/uploads/{identifier}{extension}','cover':cover_url}

    class MediaMetadata(BaseModel):
        name: str=Field(max_length=200)
        tags: list[str]=Field(max_length=20)

    class MediaActions(BaseModel):
        action: Literal['recycle','restore','purge','removeAlbum']
        ids: list[str]=Field(min_length=1,max_length=100)

    @app.get('/api/media')
    def media_list(request: Request,view: Literal['active','trash']='active',category: str='all',q: str=Query('',max_length=500),page: int=Query(1,ge=1),pageSize: int=Query(24,ge=1,le=100),user=Depends(require_admin)):
        if category not in ('all',*CATEGORIES):raise HTTPException(422,'Invalid media category')
        # The API listener and trusted admin are also valid local URL origins.
        media.origins.add(str(request.base_url).rstrip('/'))
        try:return media.list(view,category,q,page,pageSize)
        except (ValueError,OSError,TypeError,KeyError,yaml.YAMLError):raise HTTPException(409,'Media inventory or references could not be scanned safely') from None

    @app.patch('/api/media/{identifier}')
    def media_metadata(identifier: str,payload: MediaMetadata,user=Depends(require_admin)):
        try:return media.update(identifier,payload.name,payload.tags)
        except ValueError as error:raise HTTPException(422,str(error)) from None

    @app.post('/api/media/actions')
    def media_actions(payload: MediaActions,user=Depends(require_admin)):
        if any(not ID.fullmatch(identifier) for identifier in payload.ids):raise HTTPException(422,'Invalid media identifier')
        return media.actions(payload.action,list(dict.fromkeys(payload.ids)))

    @app.get('/api/media/{identifier}/preview')
    def media_preview(identifier: str,user=Depends(require_admin)):
        try:path=media.preview(identifier)
        except (ValueError,OSError,TypeError,KeyError,yaml.YAMLError,Image.DecompressionBombError):raise HTTPException(404,'Media preview unavailable') from None
        return FileResponse(path,media_type='image/webp',headers={'Cache-Control':'private, max-age=60','X-Content-Type-Options':'nosniff'})

    from .gpu import router as gpu_router
    app.include_router(gpu_router)
    return app
