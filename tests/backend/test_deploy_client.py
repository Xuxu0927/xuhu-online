import importlib.util,json,subprocess,sys
from pathlib import Path

def test_build_registry_override_is_explicit_and_rejects_shell_input():
    import pytest
    path=Path(__file__).resolve().parents[2]/'scripts/deploy-cloud.py'
    spec=importlib.util.spec_from_file_location('deploy_registry',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    assert module.pip_index_prefix(None)==''
    assert module.pip_index_prefix('https://mirrors.aliyun.com/pypi/simple/')=='env PIP_INDEX_URL=https://mirrors.aliyun.com/pypi/simple/ '
    for invalid in ['http://untrusted.test/simple/','https://pypi.org/simple;whoami','$(cat secret)']:
        with pytest.raises(ValueError):module.pip_index_prefix(invalid)

def test_transient_status_failures_never_restart_deployment(tmp_path,monkeypatch,capsys):
    path=Path(__file__).resolve().parents[2]/'scripts/deploy-cloud.py'
    spec=importlib.util.spec_from_file_location('deploy_client',path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    monkeypatch.setattr(module,'ROOT',tmp_path)
    key=tmp_path/'identity';trust=tmp_path/'known-hosts';key.write_text('fixture');trust.write_text('fixture')
    monkeypatch.setattr(sys,'argv',['deploy-cloud.py','--identity',str(key),'--known-hosts',str(trust)])
    monkeypatch.setattr(module,'package_source',lambda output:1);monkeypatch.setattr(module.time,'sleep',lambda seconds:None)
    monkeypatch.setattr(module,'prepare_local_web',lambda output,source:None)
    monkeypatch.setattr(module.subprocess,'run',lambda *args,**kwargs:None)
    calls=[];status_queries=0
    def query(command,**kwargs):
        nonlocal status_queries
        calls.append(command[-1])
        if command[-1].startswith('sudo python3'):return json.dumps({'status':'/opt/xhblogs/backups/fixture.status.json','log':'fixture.log'})
        status_queries+=1
        if status_queries<=2:raise subprocess.CalledProcessError(255,command)
        if status_queries==3:return 'RUNNING'
        return json.dumps({'success':True,'release':'candidate-test','sourceBackup':'fixture.backup'})
    monkeypatch.setattr(module.subprocess,'check_output',query)
    module.main()
    assert sum(command.startswith('sudo python3') for command in calls)==1
    assert status_queries==4
    assert 'Verified release: candidate-test' in capsys.readouterr().out
