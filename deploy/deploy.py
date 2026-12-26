"""Build candidates; preserve the last verified image pair until healthy promotion."""
import json
import os
import subprocess
import uuid
import argparse
import re
import threading
import time
import hashlib
from pathlib import Path

BUILD_CHECK_INTERVAL=2
BUILD_TIMEOUT=600
BUILD_MEMORY_RESERVE=320*1024*1024

def api_source_hash(root):
    required=[root/'my-blog-manager/requirements.txt',root/'XHBlogs/data/media-builtins.json',root/'deploy/Dockerfile.api']
    core=root/'my-blog-manager/cms_core'
    if not core.is_dir() or not all(path.is_file() for path in required):return None
    files=required+list(core.rglob('*.py'))
    seed=root/'legacy/seed'
    if seed.exists():files.extend(path for path in seed.rglob('*') if path.is_file() and not path.is_symlink() and '__pycache__' not in path.parts and not path.name.startswith('.env'))
    digest=hashlib.sha256()
    for path in sorted(files):
        digest.update(path.relative_to(root).as_posix().encode()+b'\0'+hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()

def build_memory_available():
    try:
        values=Path('/proc/meminfo').read_text().splitlines()
        return next(int(line.split()[1])*1024 for line in values if line.startswith('MemAvailable:'))
    except (OSError,ValueError,StopIteration):return None

def execute(args,env):
    process=subprocess.Popen(args,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    output=[];finished=threading.Event();failure=[];current={'container':None}
    guarded=args[:2]==['docker','build']
    def guard():
        # A root deployment may raise just this monitor thread's scheduling priority.
        try:os.setpriority(os.PRIO_PROCESS,threading.get_native_id(),-5)
        except (AttributeError,OSError):pass
        started=time.monotonic();low=0
        while not finished.wait(BUILD_CHECK_INTERVAL):
            if process.poll() is not None:return
            available=build_memory_available()
            low=low+1 if available is not None and available<BUILD_MEMORY_RESERVE else 0
            reason='Build stopped to preserve the server memory reserve' if low>=3 else 'Build exceeded its 10 minute time limit' if time.monotonic()-started>BUILD_TIMEOUT else ''
            if not reason:continue
            failure.append(reason);print(reason,flush=True)
            identifier=current['container']
            if identifier:
                try:subprocess.run(['docker','stop','-t','5',identifier],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=12,check=False)
                except (OSError,subprocess.TimeoutExpired):pass
            process.terminate()
            try:process.wait(timeout=10)
            except subprocess.TimeoutExpired:process.kill()
            return
    monitor=threading.Thread(target=guard,daemon=True) if guarded else None
    if monitor:monitor.start()
    try:
        for line in process.stdout:
            print(line,end='',flush=True);output.append(line)
            match=re.fullmatch(r' ---> Running in ([a-f0-9]{12,64})\s*',line)
            if match:current['container']=match[1]
            if current['container'] and 'Removed intermediate container '+current['container'] in line:current['container']=None
        code=process.wait()
    finally:
        finished.set()
        if monitor:monitor.join(timeout=25)
    if failure:raise RuntimeError(failure[0])
    if code:raise subprocess.CalledProcessError(code,args,output=''.join(output))
    return ''.join(output).strip()

def preflight_web(root,candidate,env,run):
    # Boot the actual Linux image and render before replacing the live containers.
    check="""const {spawn}=require('node:child_process');const child=spawn(process.execPath,['server.js'],{stdio:'inherit',env:{...process.env,HOSTNAME:'127.0.0.1',PORT:'3000'}});(async()=>{let ok=false;try{for(let i=0;i<60;i++){try{const health=await fetch('http://127.0.0.1:3000/api/health',{signal:AbortSignal.timeout(1000)});if(health.ok){const page=await fetch('http://127.0.0.1:3000/',{signal:AbortSignal.timeout(10000)});if(page.ok&&(await page.text()).includes('/_next/')){ok=true;break;}}}catch{}await new Promise(r=>setTimeout(r,250));}}finally{child.kill('SIGTERM');process.exit(ok?0:1);}})();"""
    run(['docker','run','--rm','--network','none','--memory','384m','--cpus','.5','--entrypoint','node','-e','CONTENT_ROOT=/data/content','-v',str(root/'runtime/content')+':/data/content:ro','xhblogs-web:'+candidate,'-e',check],env)

def deploy(root: Path,run=execute):
    root=root.resolve();compose=root/'deploy/compose.yaml'
    if not compose.exists():raise ValueError('Deployment root has no compose.yaml')
    for relative in ['runtime/content','runtime/secrets','backups']:(root/relative).mkdir(parents=True,exist_ok=True)
    (root/'runtime/secrets').chmod(0o700);(root/'backups').chmod(0o700)
    state_file=root/'deploy/.release-state.json'
    state=json.loads(state_file.read_text()) if state_file.exists() else {'stable':{},'previous':{}}
    source_hash=api_source_hash(root);api_cache=root/'deploy/.api-source.json'
    try:verified_api=json.loads(api_cache.read_text())
    except (OSError,ValueError):verified_api={}
    candidate='candidate-'+uuid.uuid4().hex[:12]
    env={**os.environ,'RELEASE_TAG':candidate}
    command=['docker','compose','--project-directory',str(root/'deploy'),'-f',str(compose)]
    run(command+['config','--quiet'],env)
    running_api=run(command+['ps','-q','api'],env)
    if running_api:run(command+['exec','-T','api','python','-m','cms_core.cli','backup','--archive','/backups/pre-'+candidate+'.tar.gz'],env)
    # Build never changes current/previous tags or the committed release manifest.
    build_env={**env,'DOCKER_BUILDKIT':'0'}
    for service in ['api','web']:
        if service=='api' and source_hash and verified_api.get('sourceHash')==source_hash and verified_api.get('image')==state.get('stable',{}).get('api'):
            print('Reusing unchanged verified API image',flush=True)
            run(['docker','tag',verified_api['image'],f'xhblogs-api:{candidate}'],env);continue
        available=build_memory_available()
        if run is execute and available is not None and available<768*1024*1024:raise RuntimeError('Not enough free memory to safely start a build')
        index_args=['--build-arg','PIP_INDEX_URL='+os.environ['PIP_INDEX_URL']] if service=='api' and os.environ.get('PIP_INDEX_URL') else []
        memory,swap,cpu='896m','1280m','100000'
        run(['docker','build','--memory',memory,'--memory-swap',swap,'--cpu-period','100000','--cpu-quota',cpu,*index_args,'-f',str(root/f'deploy/Dockerfile.{service}'),'-t',f'xhblogs-{service}:{candidate}',str(root)],build_env)
    preflight_web(root,candidate,env,run)
    try:
        run(command+['up','-d','--wait','--wait-timeout','120'],env)
    except subprocess.CalledProcessError:
        if set(state.get('stable',{}))=={'api','web'}:
            for service,image in state['stable'].items():run(['docker','tag',image,'xhblogs-'+service+':current'],env)
            run(command+['up','-d','--no-build','--wait','--wait-timeout','120'],{**env,'RELEASE_TAG':'current'})
        raise
    stable={service:run(['docker','image','inspect','--format','{{.Id}}',f'xhblogs-{service}:{candidate}'],env) for service in ['api','web']}
    if set(state.get('stable',{}))=={'api','web'}:
        for service,image in state['stable'].items():run(['docker','tag',image,'xhblogs-'+service+':previous'],env)
    for service in ['api','web']:run(['docker','tag',f'xhblogs-{service}:{candidate}',f'xhblogs-{service}:current'],env)
    updated={'stable':stable,'previous':state.get('stable',{}),'release':candidate}
    temporary=state_file.with_suffix('.tmp');temporary.write_text(json.dumps(updated,indent=2)+'\n');temporary.chmod(0o600);os.replace(temporary,state_file)
    if source_hash:
        try:
            temporary=api_cache.with_suffix('.tmp');temporary.write_text(json.dumps({'image':stable['api'],'sourceHash':source_hash})+'\n');temporary.chmod(0o600);os.replace(temporary,api_cache)
        except OSError:print('API reuse metadata could not be saved; the next deploy will rebuild it.',flush=True)
    return updated

def rollback(root: Path,run=execute):
    root=root.resolve();state_file=root/'deploy/.release-state.json'
    state=json.loads(state_file.read_text())
    previous=state.get('previous',{})
    if set(previous)!={'api','web'}:raise ValueError('No previous verified release exists')
    env={**os.environ,'RELEASE_TAG':'current'}
    for service,image in previous.items():run(['docker','tag',image,'xhblogs-'+service+':current'],env)
    run(['docker','compose','--project-directory',str(root/'deploy'),'-f',str(root/'deploy/compose.yaml'),'up','-d','--no-build','--wait','--wait-timeout','120'],env)
    updated={'stable':previous,'previous':state['stable'],'release':'rollback'}
    temporary=state_file.with_suffix('.tmp');temporary.write_text(json.dumps(updated,indent=2)+'\n');temporary.chmod(0o600);os.replace(temporary,state_file)
    return updated

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--rollback',action='store_true');args=parser.parse_args()
    (rollback if args.rollback else deploy)(Path(__file__).resolve().parents[1])
    print('Application healthy. Verify the independent Nginx entry.')
