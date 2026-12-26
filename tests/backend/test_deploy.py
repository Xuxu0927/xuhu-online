import importlib.util
import json
import subprocess
from pathlib import Path
import pytest
import threading

def load_deployer():
    path=Path(__file__).resolve().parents[2]/'deploy/deploy.py'
    spec=importlib.util.spec_from_file_location('site_deployer',path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

def test_failed_build_and_retry_preserve_last_working_image_pair(tmp_path):
    (tmp_path/'deploy').mkdir();(tmp_path/'deploy/compose.yaml').write_text('name: test')
    state={'stable':{'api':'old-api','web':'old-web'},'previous':{}}
    (tmp_path/'deploy/.release-state.json').write_text(json.dumps(state))
    tags={};fail=True
    def run(args,env):
        nonlocal fail
        if 'build' in args and any(value.startswith('xhblogs-web:') for value in args) and fail:
            fail=False;raise subprocess.CalledProcessError(1,args)
        if args[:3]==['docker','image','inspect']:
            return 'new-api' if 'api:' in args[-1] else 'new-web'
        if args[:2]==['docker','tag']:tags[args[-1]]=args[-2]
        return ''
    module=load_deployer()
    with pytest.raises(subprocess.CalledProcessError):module.deploy(tmp_path,run)
    assert not tags
    assert json.loads((tmp_path/'deploy/.release-state.json').read_text())==state
    module.deploy(tmp_path,run)
    assert tags['xhblogs-api:previous']=='old-api'
    assert tags['xhblogs-web:previous']=='old-web'

def test_rollback_updates_committed_stable_pair(tmp_path):
    (tmp_path/'deploy').mkdir();(tmp_path/'deploy/compose.yaml').write_text('name: test')
    state={'stable':{'api':'new-api','web':'new-web'},'previous':{'api':'old-api','web':'old-web'}}
    (tmp_path/'deploy/.release-state.json').write_text(json.dumps(state))
    tags={}
    def run(args,env):
        if args[:2]==['docker','tag']:tags[args[-1]]=args[-2]
        return ''
    load_deployer().rollback(tmp_path,run)
    result=json.loads((tmp_path/'deploy/.release-state.json').read_text())
    assert result['stable']==state['previous']
    assert tags['xhblogs-api:current']=='old-api'

def test_preflight_failure_never_switches_live_containers(tmp_path):
    (tmp_path/'deploy').mkdir();(tmp_path/'deploy/compose.yaml').write_text('name: test')
    state={'stable':{'api':'old-api','web':'old-web'},'previous':{}}
    (tmp_path/'deploy/.release-state.json').write_text(json.dumps(state))
    commands=[]
    def run(args,env):
        commands.append(args)
        if args[:3]==['docker','run','--rm']:raise subprocess.CalledProcessError(1,args)
        return ''
    with pytest.raises(subprocess.CalledProcessError):load_deployer().deploy(tmp_path,run)
    assert not any('up' in args or args[:2]==['docker','tag'] for args in commands)
    assert json.loads((tmp_path/'deploy/.release-state.json').read_text())==state

@pytest.mark.parametrize('failure_mode,expected',[('memory','memory reserve'),('timeout','time limit')])
def test_memory_guard_stops_only_current_build_container(monkeypatch,failure_mode,expected):
    module=load_deployer();stopped=threading.Event();commands=[]
    class Output:
        def __iter__(self):
            yield ' ---> Running in abcdef012345\n'
            stopped.wait(2)
    class Process:
        stdout=Output()
        def poll(self):return 143 if stopped.is_set() else None
        def terminate(self):stopped.set()
        def kill(self):stopped.set()
        def wait(self,timeout=None):stopped.set();return 143
    monkeypatch.setattr(module,'build_memory_available',lambda:(10 if failure_mode=='memory' else 1024)*1024*1024)
    monkeypatch.setattr(module,'BUILD_CHECK_INTERVAL',.01)
    monkeypatch.setattr(module,'BUILD_TIMEOUT',.02 if failure_mode=='timeout' else 600)
    monkeypatch.setattr(module.subprocess,'Popen',lambda *args,**kwargs:Process())
    monkeypatch.setattr(module.subprocess,'run',lambda args,**kwargs:commands.append(args))
    with pytest.raises(RuntimeError,match=expected):
        module.execute(['docker','build','-t','xhblogs-web:candidate-test','.'],{})
    assert commands==[['docker','stop','-t','5','abcdef012345']]

def test_verified_unchanged_api_is_reused_but_backend_edits_rebuild(tmp_path):
    module=load_deployer();(tmp_path/'deploy').mkdir();(tmp_path/'deploy/compose.yaml').write_text('name: test')
    for name in ['my-blog-manager/cms_core/main.py','my-blog-manager/requirements.txt','XHBlogs/data/media-builtins.json','deploy/Dockerfile.api']:
        target=tmp_path/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_text('fixture')
    fingerprint=module.api_source_hash(tmp_path)
    (tmp_path/'deploy/.api-source.json').write_text(json.dumps({'image':'old-api','sourceHash':fingerprint}))
    (tmp_path/'deploy/.release-state.json').write_text(json.dumps({'stable':{'api':'old-api','web':'old-web'},'previous':{}}))
    commands=[]
    def run(args,env):
        commands.append(args)
        if args[:3]==['docker','image','inspect']:return 'old-api' if 'api:' in args[-1] else 'new-web'
        return ''
    module.deploy(tmp_path,run)
    assert not any(args[:2]==['docker','build'] and 'xhblogs-api:' in ' '.join(args) for args in commands)
    assert any(args[:3]==['docker','tag','old-api'] for args in commands)
    (tmp_path/'my-blog-manager/cms_core/main.py').write_text('changed');commands.clear();module.deploy(tmp_path,run)
    assert any(args[:2]==['docker','build'] and 'xhblogs-api:' in ' '.join(args) for args in commands)
