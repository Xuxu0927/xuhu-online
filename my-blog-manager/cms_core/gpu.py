"""Authenticated admin console and encrypted, outbound-only GPU worker exchange."""
import base64
import hashlib
import io
import json
import re
import time
import uuid
import zipfile
from urllib.parse import urlsplit
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from .auth import require_admin
from .storage import read_json, write_json, lock

ID=re.compile(r'^[a-f0-9]{32}$')
TERMINAL={'completed','failed','stopped'}
router=APIRouter()


def store(request):
    root=request.app.state.secrets/'gpu'
    root.mkdir(parents=True,exist_ok=True)
    return root


def state(root):return read_json(root/'state.json',{'nodes':{},'jobs':{}})


def identify(value):
    if not ID.fullmatch(value):raise HTTPException(404,'Unknown identifier')
    return value


class NodeInput(BaseModel):
    name:str=Field(min_length=1,max_length=80)
    hub:str=Field(max_length=300)


@router.get('/api/gpu')
def overview(request:Request,user=Depends(require_admin)):
    root=store(request)
    with lock(root):data=state(root)
    nodes=[{k:v for k,v in n.items() if k not in ('key','nonces')} for n in data['nodes'].values()]
    jobs=sorted(data['jobs'].values(),key=lambda j:j['created'],reverse=True)
    return {'nodes':nodes,'jobs':jobs[:40],'now':time.time()}


@router.post('/api/gpu/nodes')
def add_node(payload:NodeInput,request:Request,user=Depends(require_admin)):
    parsed=urlsplit(payload.hub)
    if parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('','/'):
        raise HTTPException(422,'填写GPU服务器能访问的网站根地址，例如 https://xuhu.online')
    identifier=uuid.uuid4().hex;key=Fernet.generate_key().decode()
    root=store(request)
    with lock(root):
        data=state(root)
        if len(data['nodes'])>=10:raise HTTPException(409,'最多配置10个节点')
        data['nodes'][identifier]=dict(id=identifier,name=payload.name.strip(),key=key,last_seen=0,nonces={})
        write_json(root/'state.json',data)
        (root/'state.json').chmod(0o600)
    pairing=base64.urlsafe_b64encode(json.dumps(dict(hub=payload.hub.rstrip('/'),node=identifier,key=key)).encode()).decode()
    return {'id':identifier,'pairingCode':pairing}


@router.post('/api/gpu/jobs')
async def queue_job(request:Request,node:str=Form(...),gpu:int=Form(0),file:UploadFile=File(...),user=Depends(require_admin)):
    identify(node)
    if gpu<0 or gpu>15:raise HTTPException(422,'GPU编号须为0—15')
    blob=await file.read(8*1024*1024+1)
    if len(blob)>8*1024*1024:raise HTTPException(413,'代码包上限8MB；不要上传环境或结果')
    try:
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            names=z.namelist()
            if len(names)>2000 or sum(x.file_size for x in z.infolist())>100*1024*1024:raise ValueError()
            required={'idea2_fed_agentic_uav/run.py','idea2_fed_agentic_uav/server_manage.py','idea2_fed_agentic_uav/bundle_manifest.json'}
            if not required.issubset(names) or z.testzip():raise ValueError()
            manifest=json.loads(z.read('idea2_fed_agentic_uav/bundle_manifest.json'))
    except (zipfile.BadZipFile,ValueError,KeyError):raise HTTPException(422,'请选择当前工具生成的server_training_bundle.zip') from None
    root=store(request);identifier=uuid.uuid4().hex
    with lock(root):
        data=state(root)
        if node not in data['nodes']:raise HTTPException(404,'节点不存在')
        if any(j['node']==node and j['status'] not in TERMINAL for j in data['jobs'].values()):raise HTTPException(409,'此节点已有排队、运行或传输中的任务')
        folder=root/identifier;folder.mkdir();(folder/'source.zip').write_bytes(blob)
        job=dict(id=identifier,node=node,gpu=gpu,status='queued',created=time.time(),build_id=manifest.get('build_id',''),
                 progress=0,log='',artifacts=[],stop_requested=False)
        data['jobs'][identifier]=job;write_json(root/'state.json',data)
    return job


@router.post('/api/gpu/jobs/{job}/stop')
def stop_job(job:str,request:Request,user=Depends(require_admin)):
    root=store(request);identify(job)
    with lock(root):
        data=state(root);entry=data['jobs'].get(job)
        if not entry:raise HTTPException(404,'任务不存在')
        if entry['status']=='queued':entry['status']='stopped'
        elif entry['status'] not in TERMINAL:entry['stop_requested']=True
        write_json(root/'state.json',data)
    return {'success':True}


@router.get('/api/gpu/jobs/{job}/artifact/{kind}')
def artifact(job:str,kind:str,request:Request,user=Depends(require_admin)):
    root=store(request);identify(job)
    if kind not in ('report','results'):raise HTTPException(404,'未知文件')
    data=state(root);entry=data['jobs'].get(job)
    if not entry or kind not in entry['artifacts']:raise HTTPException(404,'文件尚未回传')
    path=root/job/('report.html' if kind=='report' else 'results.zip')
    headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
    if kind=='report':
        headers['Content-Security-Policy']="sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'"
        return FileResponse(path,media_type='text/html',headers=headers)
    return FileResponse(path,filename='results_'+job+'.zip',media_type='application/zip',headers=headers)


class Envelope(BaseModel):
    message:str=Field(max_length=2*1024*1024)


@router.post('/api/gpu-agent/{node}')
def exchange(node:str,envelope:Envelope,request:Request):
    root=store(request);identify(node)
    with lock(root):
        data=state(root);entry=data['nodes'].get(node)
        if not entry:raise HTTPException(403,'Unknown node')
        cipher=Fernet(entry['key'].encode())
        try:
            payload=json.loads(cipher.decrypt(envelope.message.encode(),ttl=300))
            nonce=payload['nonce'];identify(nonce)
            if nonce in entry['nonces']:raise ValueError('replay')
        except (InvalidToken,ValueError,KeyError,TypeError):raise HTTPException(403,'Invalid encrypted request') from None
        entry['nonces']={k:v for k,v in entry['nonces'].items() if v>time.time()-300}
        entry['nonces'][nonce]=time.time();entry['last_seen']=time.time()
        action=payload.get('action');reply={}
        if action=='poll':
            update=payload.get('update') or {};job=data['jobs'].get(update.get('id'))
            if job and job['node']==node and job['status'] not in TERMINAL:
                if update.get('status') in ('running','uploading','failed','stopped'):job['status']=update['status']
                job['log']=str(update.get('log',''))[-20000:]
                job['progress']=min(100,max(0,float(update.get('progress',0))))
                job['updated']=time.time()
                if update.get('error'):job['error']=str(update['error'])[:1000]
            current=next((j for j in data['jobs'].values() if j['node']==node and j['status'] not in TERMINAL),None)
            if current:
                if current['status']=='queued':current['status']='running'
                reply={'job':{k:current[k] for k in ('id','gpu','status','stop_requested')}}
        else:
            job=data['jobs'].get(payload.get('job'))
            if not job or job['node']!=node:raise HTTPException(404,'Unknown job')
            folder=root/job['id']
            if action=='bundle':
                blob=(folder/'source.zip').read_bytes()
                reply={'data':base64.b64encode(blob).decode(),'sha256':hashlib.sha256(blob).hexdigest()}
            elif action in ('chunk','finish'):
                kind=payload.get('kind')
                if kind not in ('report','results'):raise HTTPException(422,'Unknown artifact')
                target=folder/('report.html' if kind=='report' else 'results.zip');partial=target.with_suffix('.partial')
                if action=='chunk':
                    try:blob=base64.b64decode(payload.get('data',''),validate=True);offset=int(payload['offset'])
                    except (ValueError,KeyError,TypeError):raise HTTPException(422,'Invalid chunk') from None
                    size=partial.stat().st_size if partial.exists() else 0
                    if len(blob)>256*1024 or offset<0 or offset+len(blob)>(16*1024*1024 if kind=='report' else 512*1024*1024):raise HTTPException(413,'Artifact too large')
                    if offset==size:
                        with partial.open('ab') as stream:stream.write(blob)
                    elif offset>size:raise HTTPException(409,'Chunk offset mismatch')
                    else:
                        with partial.open('rb') as stream:stream.seek(offset);saved=stream.read(len(blob))
                        if saved!=blob:raise HTTPException(409,'Chunk content mismatch')
                    reply={'offset':partial.stat().st_size}
                else:
                    if target.exists() and kind in job['artifacts']:reply={'complete':True}
                    else:
                        if not partial.exists() or partial.stat().st_size!=int(payload.get('size',-1)):raise HTTPException(409,'Incomplete artifact')
                        digest=hashlib.sha256()
                        with partial.open('rb') as stream:
                            for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
                        if digest.hexdigest()!=payload.get('sha256'):raise HTTPException(409,'Artifact hash mismatch')
                        partial.replace(target)
                        if kind not in job['artifacts']:job['artifacts'].append(kind)
                        reply={'complete':True}
            elif action=='done':
                if 'results' not in job['artifacts']:raise HTTPException(409,'Results have not finished uploading')
                job['status']='completed';job['progress']=100;job['updated']=time.time();reply={'complete':True}
            else:raise HTTPException(422,'Unknown action')
        write_json(root/'state.json',data)
    return {'message':cipher.encrypt(json.dumps({'nonce':nonce,**reply}).encode()).decode()}
