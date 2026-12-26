"""Server-side source backup and bounded deployment; invoked by deploy-cloud.py."""
import argparse,json,os,subprocess,sys,tarfile,time
from pathlib import Path,PurePosixPath

ROOT=Path('/opt/xhblogs')
PREFIXES=('XHBlogs/','my-blog-manager/cms_core/','legacy/seed/','deploy/','scripts/','tests/backend/')
EXACT={'.dockerignore','my-blog-manager/requirements.txt','my-blog-manager/requirements-dev.txt'}

def warm_reading(root):
    """Prime at most four expensive chapters in order, with no external network."""
    from http.client import HTTPConnection
    from urllib.parse import quote
    import re
    content=root/'runtime/content'
    if not (content/'series.json').is_file():return
    try:
        records=json.loads((content/'series.json').read_text())
        candidates=[]
        for series in records:
            owner=series['id']
            if not re.fullmatch(r'[\w-]{1,120}',owner):continue
            for slug in series.get('articleIds',[]):
                if not re.fullmatch(r'[\w-]{1,120}',slug):continue
                file=content/'chapters'/(slug+'.md')
                if file.is_symlink() or not file.is_file():continue
                size=file.stat().st_size
                if size>=6000:candidates.append((size,quote(owner),quote(slug)))
        warmed=0
        for _,owner,slug in sorted(candidates,reverse=True)[:4]:
            client=HTTPConnection('127.0.0.1',18080,timeout=8)
            try:
                client.request('GET','/series/'+owner+'/'+slug,headers={'Host':'xuhu.online'})
                response=client.getresponse()
                if response.status==200:
                    while response.read(65536):pass
                    warmed+=1
            finally:client.close()
            time.sleep(.4)
        print('Pre-rendered reading pages',warmed,flush=True)
    except Exception as exc:
        # Promotion has completed. A missing page or cold render must not cause redeployment.
        print('Optional pre-render skipped',type(exc).__name__,flush=True)

def worker(archive,artifact=None):
    import fcntl
    status=archive.with_suffix('.status.json')
    try:
        with (ROOT/'backups/deployment.lock').open('a') as handle:
            fcntl.flock(handle,fcntl.LOCK_EX|fcntl.LOCK_NB)
            processes=subprocess.check_output(['ps','-eo','args'],text=True).splitlines()
            if any(line.startswith(('docker build ','python3 -u /opt/xhblogs/backups/resource-limited-deploy.py','python3 -u /opt/xhblogs/backups/frontend-only-deploy.py')) for line in processes):raise RuntimeError('Another deployment is active')
            backup=archive.with_suffix('.source-backup.tar.gz')
            with tarfile.open(archive) as package:
                members=package.getmembers()
                if not members:raise ValueError('Empty package')
                for item in members:
                    name=PurePosixPath(item.name)
                    if not item.isfile() or name.is_absolute() or '..' in name.parts or not(item.name.startswith(PREFIXES) or item.name in EXACT):raise ValueError('Invalid source path')
                    if any(part in {'runtime','secrets','node_modules','.next','.git','.backups'} for part in name.parts) or name.name.startswith(('.env','.release-state','.api-source')):raise ValueError('Private source path')
                    if not(ROOT/item.name).resolve().is_relative_to(ROOT.resolve()):raise ValueError('Source escapes root')
                with tarfile.open(backup,'w:gz') as saved:
                    for item in members:
                        target=ROOT/item.name
                        if target.exists():saved.add(target,arcname=item.name)
                print('SOURCE_BACKUP',backup,flush=True)
                package.extractall(ROOT,filter='data')
            if artifact:
                import importlib.util
                sys.path.insert(0,str(ROOT/'scripts'))
                from prebuilt_release import install_prebuilt,artifact_runner
                directory=install_prebuilt(ROOT,artifact)
                spec=importlib.util.spec_from_file_location('release_transaction',ROOT/'deploy/deploy.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
                module.deploy(ROOT,run=artifact_runner(ROOT,module,directory))
            else:subprocess.run(['nice','-n','10','ionice','-c','2','-n','7','python3','-u',str(ROOT/'deploy/deploy.py')],cwd=ROOT,env={**os.environ,'PIP_INDEX_URL':os.environ.get('PIP_INDEX_URL','https://pypi.org/simple')},check=True)
            release=json.loads((ROOT/'deploy/.release-state.json').read_text())
            warm_reading(ROOT)
            status.write_text(json.dumps({'success':True,'release':release['release'],'sourceBackup':str(backup)}))
    except Exception as error:
        print('DEPLOY_FAILED',error,flush=True)
        status.write_text(json.dumps({'success':False,'error':str(error)}))
        raise

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('archive');parser.add_argument('--worker',action='store_true');parser.add_argument('--artifact');args=parser.parse_args()
    archive=Path(args.archive).resolve()
    if archive.parent!=(ROOT/'backups').resolve() or not archive.name.startswith('source-') or not archive.name.endswith('.tar.gz'):raise ValueError('Invalid archive location')
    if args.worker:worker(archive,Path(args.artifact) if args.artifact else None)
    else:
        with archive.with_suffix('.log').open('w') as output:
            command=['nice','-n','10','ionice','-c','2','-n','7','python3','-u',str(Path(__file__).resolve()),str(archive),'--worker']
            if args.artifact:command.extend(['--artifact',args.artifact])
            job=subprocess.Popen(command,cwd=ROOT,stdin=subprocess.DEVNULL,stdout=output,stderr=subprocess.STDOUT,start_new_session=True,close_fds=True)
        print(json.dumps({'pid':job.pid,'status':str(archive.with_suffix('.status.json')),'log':str(archive.with_suffix('.log'))}),flush=True)
