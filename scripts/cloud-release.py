"""Server-side source backup and bounded deployment; invoked by deploy-cloud.py."""
import argparse,json,os,subprocess,sys,tarfile,time
from pathlib import Path,PurePosixPath

ROOT=Path('/opt/xhblogs')
PREFIXES=('XHBlogs/','my-blog-manager/cms_core/','legacy/seed/','deploy/','scripts/','tests/backend/')
EXACT={'.dockerignore','my-blog-manager/requirements.txt','my-blog-manager/requirements-dev.txt'}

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
