import pytest
from cms_core.security import totp, verify_totp
from cms_core.storage import read_json
from test_online_admin import client, CREDENTIALS, ORIGIN

HEADERS={'Origin':ORIGIN}

def test_rfc_totp_vector():
    secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
    assert totp(secret,1)=='287082'

def test_untrusted_forwarding_cannot_evade_limit(client):
    for i in range(10):
        assert client.post('/api/auth/login',json={**CREDENTIALS,'password':'wrong'},headers={**HEADERS,'X-Real-IP':f'1.1.1.{i}'}).status_code==401
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=HEADERS).status_code==429

def test_totp_enrollment_recovery_and_audit(client):
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=HEADERS).status_code==200
    assert client.post('/api/auth/totp/enroll',json={'currentPassword':'wrong'},headers=HEADERS).status_code==401
    response=client.post('/api/auth/totp/enroll',json={'currentPassword':CREDENTIALS['password']},headers=HEADERS)
    secret=response.json()['secret']
    assert client.get('/api/auth/session').json()['totpEnabled'] is False
    response=client.post('/api/auth/totp/confirm',json={'code':totp(secret)},headers=HEADERS)
    assert response.status_code==200
    recovery=response.json()['recoveryCodes']
    assert client.get('/api/auth/session').status_code==401
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=HEADERS).status_code==401
    assert client.post('/api/auth/login',json={**CREDENTIALS,'code':recovery[0]},headers=HEADERS).status_code==200
    assert client.post('/api/auth/login',json={**CREDENTIALS,'code':recovery[0]},headers=HEADERS).status_code==401
    admin=read_json(client.app.state.secrets/'admin.json')
    assert recovery[1] not in str(admin)
    assert client.post('/api/auth/totp/disable',json={'currentPassword':CREDENTIALS['password'],'code':recovery[1]},headers=HEADERS).status_code==200
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=HEADERS).status_code==200
    log=str(read_json(client.app.state.secrets/'audit.json'))
    assert secret not in log and CREDENTIALS['password'] not in log and recovery[0] not in log

def test_trusted_proxy_ip_validation(monkeypatch):
    from types import SimpleNamespace
    from cms_core.security import client_ip
    request=SimpleNamespace(client=SimpleNamespace(host='172.20.0.3'),headers={'x-real-ip':'203.0.113.7'})
    monkeypatch.setenv('CMS_TRUSTED_PROXY_IPS','172.20.0.0/24')
    assert client_ip(request)=='203.0.113.7'
    request.headers={'x-real-ip':'203.0.113.7, 1.1.1.1'}
    assert client_ip(request)=='172.20.0.3'
    monkeypatch.setenv('CMS_TRUSTED_PROXY_IPS','10.0.0.0/8')
    request.headers={'x-real-ip':'203.0.113.7'}
    assert client_ip(request)=='172.20.0.3'


def test_replay_and_window(monkeypatch):
    import cms_core.security as security
    monkeypatch.setattr(security.time,'time',lambda:3000)
    secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
    assert security.verify_totp(secret,security.totp(secret,100))==100
    assert security.verify_totp(secret,security.totp(secret,100),100) is None
    assert security.verify_totp(secret,security.totp(secret,98)) is None
