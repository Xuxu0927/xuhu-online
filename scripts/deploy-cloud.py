"""Upload application source only, then wait for the backed-up cloud release."""
import argparse,datetime,hashlib,json,os,subprocess,sys,tarfile,time,uuid
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

def pip_index_prefix(value):
    if value is None:return ''
    if value not in {'https://pypi.org/simple','https://mirrors.aliyun.com/pypi/simple/'}:raise ValueError('Unsupported package index')
    return 'env PIP_INDEX_URL='+value+' '
def package_source(output):
    excluded={'node_modules','.next','__pycache__','.pytest_cache','.test-temp','.backups','.cache','frontend-output','test-results','playwright-report'}
    files=[]
    for prefix in ['XHBlogs','my-blog-manager/cms_core','legacy/seed','deploy','scripts','tests/backend']:
        for path in (ROOT/prefix).rglob('*'):
            parts=path.relative_to(ROOT).parts
            if not path.is_file() or path.is_symlink() or any(part in excluded for part in parts):continue
            if 'tests' in parts and prefix!='tests/backend':continue
            if path.name.startswith(('.env','.release-state','.api-source')) or path.name in {'tsconfig.tsbuildinfo','next-env.d.ts','AGENTS.md'} or path.suffix=='.pyc':continue
            if path.name.lower().startswith('readme'):continue
            files.append(path)
    files.extend(ROOT/name for name in ['.dockerignore','my-blog-manager/requirements.txt','my-blog-manager/requirements-dev.txt'])
    with tarfile.open(output,'w:gz') as bundle:
        for path in sorted(set(files)):bundle.add(path,arcname=path.relative_to(ROOT).as_posix())
    return len(set(files))

def prepare_local_web(output,source):
    env={**os.environ,'NODE_OPTIONS':'--max-old-space-size=1024'};env.pop('XH_DEFER_TYPECHECK',None)
    subprocess.run(['npm.cmd' if os.name=='nt' else 'npm','--prefix',str(ROOT/'XHBlogs'),'run','build'],cwd=ROOT,env=env,check=True)
    with tarfile.open(source) as package:
        if any(hashlib.sha256(package.extractfile(item).read()).digest()!=hashlib.sha256((ROOT/item.name).read_bytes()).digest() for item in package.getmembers() if item.isfile()):raise RuntimeError('Source changed during the build. Save edits and retry.')
    subprocess.run([sys.executable,str(ROOT/'scripts/prepare-prebuilt-web.py'),'--output',str(output)],check=True)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--package-only',action='store_true');parser.add_argument('--cloud-build',action='store_true');parser.add_argument('--pip-index-url',choices=['https://pypi.org/simple','https://mirrors.aliyun.com/pypi/simple/']);parser.add_argument('--identity',default=str(Path.home()/'.ssh/xhblogs_aliyun_8_133_165_170'));parser.add_argument('--known-hosts',default=str(Path.home()/'.ssh/known_hosts_xhblogs_aliyun'));args=parser.parse_args()
    stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+uuid.uuid4().hex[:8]
    output=ROOT/'.backups'/f'source-{stamp}.tar.gz';output.parent.mkdir(exist_ok=True)
    count=package_source(output);print(f'Source package: {output} ({count} files)',flush=True)
    if args.package_only:return
    if not Path(args.identity).is_file() or not Path(args.known_hosts).is_file():raise RuntimeError('Configure the authorized SSH identity and known-hosts file before deploying.')
    artifact=ROOT/'.backups'/f'prebuilt-web-{stamp}.tar.gz' if not args.cloud_build else None
    if artifact:prepare_local_web(artifact,output)
    options=['-i',args.identity,'-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+args.known_hosts,'-o','BatchMode=yes','-o','ConnectTimeout=12','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=3']
    host='admin@8.133.165.170';remote='/opt/xhblogs/backups/'+output.name;helper='/opt/xhblogs/backups/release-'+stamp+'.py'
    def ssh(command):return subprocess.check_output(['ssh',*options,host,command],text=True,encoding='utf8').strip()
    subprocess.run(['scp',*options,str(output),host+':'+remote],check=True)
    subprocess.run(['scp',*options,str(ROOT/'scripts/cloud-release.py'),host+':'+helper],check=True)
    if artifact:subprocess.run(['scp',*options,str(artifact),host+':/opt/xhblogs/backups/'+artifact.name],check=True)
    artifact_argument=' --artifact /opt/xhblogs/backups/'+artifact.name if artifact else ''
    receipt=json.loads(ssh(f'sudo {pip_index_prefix(args.pip_index_url)}python3 {helper} {remote}{artifact_argument}'));print('Cloud release started. Log: '+receipt['log'],flush=True)
    connection_failures=0
    for _ in range(240):
        time.sleep(5)
        try:raw=ssh(f"sudo sh -c 'if test -f {receipt['status']}; then cat {receipt['status']}; else echo RUNNING; fi'")
        except subprocess.CalledProcessError:
            connection_failures+=1
            if connection_failures>=10:
                print('Connection interrupted; cloud job continues. Check its log before starting another deployment.',flush=True);raise
            print('Connection interrupted; retrying the status query only. Cloud job continues.',flush=True)
            continue
        connection_failures=0
        if raw!='RUNNING':
            result=json.loads(raw)
            if not result['success']:raise RuntimeError('Cloud deployment failed: '+result['error']+'; log: '+receipt['log'])
            print('Verified release: '+result['release']+'\nWebsite: https://xuhu.online\nSource backup: '+result['sourceBackup'],flush=True);return
    raise TimeoutError('Cloud job still running. Check '+receipt['log']+' before retrying.')
if __name__=='__main__':main()
