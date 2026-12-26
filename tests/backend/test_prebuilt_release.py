import hashlib,importlib.util,io,json,subprocess,tarfile
from pathlib import Path
import pytest

def module():
    path=Path(__file__).resolve().parents[2]/'scripts/prebuilt_release.py'
    spec=importlib.util.spec_from_file_location('prebuilt',path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def artifact(tmp_path,unsafe=False):
    (tmp_path/'backups').mkdir();(tmp_path/'XHBlogs').mkdir();(tmp_path/'XHBlogs/package-lock.json').write_text('lock')
    archive=tmp_path/'backups/prebuilt-web-test.tar.gz'
    data={'server.js':'server','next/BUILD_ID':'id','next/server/app/page.js':'compiled','artifact.json':json.dumps({'packageLockHash':hashlib.sha256(b'lock').hexdigest(),'dependencies':['node_modules/next/package.json'],'packageVersions':{'node_modules/next/package.json':'16.4.0'}})}
    if unsafe:data['../outside']='unsafe'
    with tarfile.open(archive,'w:gz') as output:
        for name,value in data.items():
            payload=value.encode();entry=tarfile.TarInfo(name);entry.size=len(payload);output.addfile(entry,io.BytesIO(payload))
    return archive

def test_artifact_extraction_and_linux_runtime_validation(tmp_path,monkeypatch):
    loaded=module();archive=artifact(tmp_path);commands=[];monkeypatch.setattr(loaded.subprocess,'run',lambda args,**kwargs:commands.append(args))
    directory=loaded.install_prebuilt(tmp_path,archive)
    assert (tmp_path/directory/'next/server/app/page.js').read_text()=='compiled'
    assert commands[0][:3]==['docker','run','--rm'] and '--network' in commands[0]
    assert 'packageVersions' in commands[0][-1]

def test_rejects_escaping_artifact(tmp_path):
    loaded=module();archive=artifact(tmp_path,True)
    with pytest.raises(ValueError,match='Invalid compiled artifact'):loaded.install_prebuilt(tmp_path,archive)
    assert not (tmp_path/'outside').exists()

def test_cache_handler_windows_relative_paths_are_portable():
    loaded=module();root=r'C:\workspace\XHBlogs'
    config=loaded.normalize_config({'cacheHandler':r'..\runtime-cache-handler.cjs','root':root,'nested':{'cacheHandler':root+r'\runtime-cache-handler.cjs'}},root)
    assert config['cacheHandler']=='../runtime-cache-handler.cjs'
    assert config['root']=='/app'
    assert config['nested']['cacheHandler']=='/app/runtime-cache-handler.cjs'

def test_incompatible_linux_dependencies_abort_without_deployment(tmp_path,monkeypatch):
    loaded=module();archive=artifact(tmp_path)
    def incompatible(*args,**kwargs):raise subprocess.CalledProcessError(1,args[0])
    monkeypatch.setattr(loaded.subprocess,'run',incompatible)
    with pytest.raises(ValueError,match='Linux runtime dependencies differ'):loaded.install_prebuilt(tmp_path,archive)
    assert not (tmp_path/'deploy/.release-state.json').exists()

def test_verified_dependency_refresh_used_without_retagging_running_image(tmp_path,monkeypatch):
    loaded=module();archive=artifact(tmp_path);calls=[]
    def validate(args,**kwargs):
        calls.append(args)
        if 'xhblogs-web:current' in args:raise subprocess.CalledProcessError(1,args)
    monkeypatch.setattr(loaded.subprocess,'run',validate)
    directory=loaded.install_prebuilt(tmp_path,archive)
    image='xhblogs-web-runtime:'+hashlib.sha256(b'lock').hexdigest()[:12]
    assert image in calls[0] and len(calls)==1
    assert (tmp_path/directory/'runtime-image.txt').read_text()==image
    class Runner:
        @staticmethod
        def execute(args,env):calls.append(args)
    loaded.artifact_runner(tmp_path,Runner,directory)(['docker','build','-f',str(tmp_path/'deploy/Dockerfile.web'),str(tmp_path)],{})
    assert 'VERIFIED_WEB_IMAGE='+image in calls[-1]


def test_verified_current_runtime_only_when_clean_base_is_unavailable(tmp_path,monkeypatch):
    loaded=module();archive=artifact(tmp_path);calls=[]
    def validate(args,**kwargs):
        calls.append(args)
        assert '--pull=never' in args and 'none' in args
        if 'xhblogs-web:current' not in args:raise subprocess.CalledProcessError(1,args)
    monkeypatch.setattr(loaded.subprocess,'run',validate)
    directory=loaded.install_prebuilt(tmp_path,archive)
    assert len(calls)==2
    assert 'xhblogs-web:current' in calls[-1]
    assert not (tmp_path/directory/'runtime-image.txt').exists()


def test_warm_only_four_largest_existing_chapters_and_ignore_redirects(tmp_path,monkeypatch):
    import http.client
    script=Path(__file__).resolve().parents[2]/'scripts/cloud-release.py'
    spec=importlib.util.spec_from_file_location('release',script)
    loaded=importlib.util.module_from_spec(spec);spec.loader.exec_module(loaded)
    root=tmp_path/'runtime/content'
    (root/'chapters').mkdir(parents=True)
    ids=['c'+str(i) for i in range(6)]
    for i,name in enumerate(ids):
        (root/'chapters'/(name+'.md')).write_text('a'*(6100+i))
    (root/'series.json').write_text(json.dumps([{'id':'test','articleIds':ids+['../site','missing']}]))
    calls=[]
    class Local:
        def __init__(self,host,port,timeout):assert (host,port)==('127.0.0.1',18080)
        def request(self,method,path,headers):calls.append(path)
        def getresponse(self):return type('Response',(),{'status':302})
        def close(self):pass
    monkeypatch.setattr(http.client,'HTTPConnection',Local)
    monkeypatch.setattr(loaded.time,'sleep',lambda seconds:None)
    loaded.warm_reading(tmp_path)
    assert calls==['/series/test/c5','/series/test/c4','/series/test/c3','/series/test/c2']
