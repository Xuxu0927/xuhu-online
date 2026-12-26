"""Validate compiled output and reuse compatible verified Linux dependencies."""
import hashlib,json,subprocess,tarfile
from pathlib import Path,PurePosixPath

def normalize_config(value,windows_root):
    if isinstance(value,dict):
        return {key:normalize_config(child.replace('\\','/') if key=='cacheHandler' and isinstance(child,str) else child,windows_root) for key,child in value.items()}
    if isinstance(value,list):return [normalize_config(child,windows_root) for child in value]
    source=windows_root.replace('\\','/')
    if isinstance(value,str) and (value.replace('\\','/')==source or value.replace('\\','/').startswith(source+'/')):
        return '/app'+value.replace('\\','/')[len(source):]
    return value

def install_prebuilt(root,archive):
    root=Path(root);archive=Path(archive).resolve()
    if archive.parent!=(root/'backups').resolve() or not archive.name.startswith('prebuilt-web-') or not archive.name.endswith('.tar.gz'):raise ValueError('Invalid artifact location')
    destination=root/'deploy/frontend-output'/archive.name.removesuffix('.tar.gz')
    with tarfile.open(archive) as package:
        members=package.getmembers()
        for item in members:
            name=PurePosixPath(item.name)
            if not item.isfile() or name.is_absolute() or '..' in name.parts or not(item.name.startswith(('next/server/','next/static/')) or item.name in {'server.js','artifact.json'} or (len(name.parts)==2 and name.parts[0]=='next' and (name.name=='BUILD_ID' or name.suffix in {'.json','.js'}))):raise ValueError('Invalid compiled artifact')
            if not(destination/item.name).resolve().is_relative_to(destination.resolve()):raise ValueError('Artifact escapes output directory')
        metadata=json.loads(package.extractfile('artifact.json').read())
        if metadata['packageLockHash']!=hashlib.sha256((root/'XHBlogs/package-lock.json').read_bytes()).hexdigest():raise ValueError('Artifact does not match source dependencies')
        for name in metadata['dependencies']:
            path=PurePosixPath(name)
            if path.is_absolute() or '..' in path.parts or not name.startswith('node_modules/'):raise ValueError('Invalid dependency check')
        destination.mkdir(parents=True,exist_ok=False);package.extractall(destination,filter='data')
    validation='''const fs=require('fs');const data=JSON.parse(fs.readFileSync('/check/artifact.json'));const missing=data.dependencies.filter(p=>!fs.existsSync('/app/'+p));const changed=Object.entries(data.packageVersions||{}).filter(([p,v])=>!fs.existsSync('/app/'+p)||JSON.parse(fs.readFileSync('/app/'+p)).version!==v).map(([p])=>p);console.log(JSON.stringify({checked:data.dependencies.length,missing,changed}));if(missing.length||changed.length)process.exit(1);'''
    # Prefer the dependency-only base. Building on the last app image would keep a
    # new copy of every past .next and public directory in the layer chain.
    image='xhblogs-web-runtime:'+metadata['packageLockHash'][:12]
    def validate_runtime(value):subprocess.run(['docker','run','--rm','--pull=never','--network','none','--memory','128m','--cpus','.25','--entrypoint','node','-v',str(destination)+':/check:ro',value,'-e',validation],check=True)
    try:validate_runtime(image)
    except subprocess.CalledProcessError:
        try:validate_runtime('xhblogs-web:current')
        except subprocess.CalledProcessError:raise ValueError('Linux runtime dependencies differ. Update the Linux runtime image before using local compiled output.') from None
    else:
        (destination/'runtime-image.txt').write_text(image)
    return destination.relative_to(root).as_posix()

def artifact_runner(root,module,directory):
    def run(args,env):
        if args[:2]==['docker','build'] and str(root/'deploy/Dockerfile.web') in args:
            args=list(args);args[args.index('-f')+1]=str(root/'deploy/Dockerfile.web-artifact')
            args[2:2]=['--build-arg','PREBUILT_DIR='+directory]
            runtime=Path(root)/directory/'runtime-image.txt'
            if runtime.exists():
                image=runtime.read_text()
                import re
                if not re.fullmatch(r'xhblogs-web-runtime:[a-f0-9]{12}',image):raise ValueError('Invalid Linux runtime image')
                args[2:2]=['--build-arg','VERIFIED_WEB_IMAGE='+image]
        return module.execute(args,env)
    return run
