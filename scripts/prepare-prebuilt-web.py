"""Package compiled JavaScript, using Linux dependencies from a verified image."""
from pathlib import Path
from prebuilt_release import normalize_config
import argparse,hashlib,io,json,re,tarfile
parser=argparse.ArgumentParser();parser.add_argument('--output');args=parser.parse_args()
root=Path(__file__).resolve().parents[1];web=root/'XHBlogs';build=web/'.next';standalone=build/'standalone'
if not (build/'BUILD_ID').is_file() or not (standalone/'server.js').is_file():raise SystemExit('Complete the production build and typecheck first')
windows_root=str(web.resolve())
def normalize(value):
    return normalize_config(value,windows_root)
server=(standalone/'server.js').read_text(encoding='utf8')
match=re.search(r'^const nextConfig = (.+)$',server,re.M)
if not match:raise ValueError('Unexpected standalone server format')
server=server[:match.start(1)]+json.dumps(normalize(json.loads(match[1])),separators=(',',':'))+server[match.end(1):]
files=[]
for prefix in ['server','static']:
    files.extend(path for path in (build/prefix).rglob('*') if path.is_file() and not path.is_symlink())
files.extend(path for path in build.iterdir() if path.is_file() and (path.name=='BUILD_ID' or path.suffix in {'.json','.js'}) and not path.name.endswith('.nft.json'))
dependencies=[path.relative_to(standalone).as_posix() for path in (standalone/'node_modules').rglob('*') if path.is_file() and path.suffix in {'.js','.json','.mjs','.cjs'} and not any('win32' in part for part in path.parts)]
versions={}
for name in dependencies:
    if name.endswith('/package.json'):
        data=json.loads((standalone/name).read_text(encoding='utf8'))
        if isinstance(data.get('version'),str):versions[name]=data['version']
payloads={'server.js':server.encode(),'artifact.json':json.dumps({'packageLockHash':hashlib.sha256((web/'package-lock.json').read_bytes()).hexdigest(),'dependencies':dependencies,'packageVersions':versions}).encode()}
output=Path(args.output) if args.output else root/'.backups/prebuilt-web.tar.gz'
with tarfile.open(output,'w:gz') as package:
    for path in files:
        relative=path.relative_to(build).as_posix();data=path.read_bytes()
        if relative=='required-server-files.json':data=json.dumps(normalize(json.loads(data))).encode()
        elif relative=='required-server-files.js':data=('self.__SERVER_FILES_MANIFEST='+json.dumps(normalize(json.loads(data.decode().split('=',1)[1])))).encode()
        entry=tarfile.TarInfo('next/'+relative);entry.size=len(data);package.addfile(entry,io.BytesIO(data))
    for name,data in payloads.items():
        entry=tarfile.TarInfo(name);entry.size=len(data);package.addfile(entry,io.BytesIO(data))
print(json.dumps({'bytes':output.stat().st_size,'compiledFiles':len(files),'linuxDependencyChecks':len(dependencies),'file':str(output)}))
