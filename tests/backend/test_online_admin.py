import pytest
from fastapi.testclient import TestClient
from cms_core.auth import initialize_admin
from cms_core.main import create_app

ORIGIN = 'https://xuhu.online'
CREDENTIALS = {'username': 'owner', 'password': 'long-enough-test-password'}

@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.delenv('ADMIN_ALLOWED_ORIGINS', raising=False)
    initialize_admin(tmp_path / 'secrets', 'owner', CREDENTIALS['password'])
    app = create_app(tmp_path / 'content', tmp_path / 'secrets', admin_origin=ORIGIN)
    with TestClient(app, base_url=ORIGIN) as session:
        yield session

def test_online_session_requires_login_and_secure_cookie(client):
    assert client.get('/api/config').status_code == 401
    assert client.get('/api/auth/session').status_code == 401
    response = client.post('/api/auth/login', json=CREDENTIALS, headers={'Origin': ORIGIN})
    assert response.status_code == 200
    cookie = response.headers['set-cookie'].lower()
    assert 'secure' in cookie and 'httponly' in cookie and 'samesite=strict' in cookie
    assert client.get('/api/config').status_code == 200
    assert client.get('/api/auth/session').json()['username'] == 'owner'
    assert client.post('/api/auth/logout', headers={'Origin': ORIGIN}).status_code == 200
    assert client.get('/api/auth/session').status_code == 401

@pytest.mark.parametrize('origin', [None, 'null', '*', 'https://evil.test', 'https://xuhu.online.evil.test', 'http://xuhu.online', 'https://xuhu.online:444', 'https://xuhu.online/'])
def test_cross_origin_login_rejected(client, origin):
    headers = {'Host': 'evil.test'}
    if origin is not None:
        headers['Origin'] = origin
    assert client.post('/api/auth/login', json=CREDENTIALS, headers=headers).status_code == 403

def test_optional_tunnel_origin_is_explicit(client, monkeypatch):
    headers = {'Origin': 'http://localhost:18081'}
    assert client.post('/api/auth/login', json=CREDENTIALS, headers=headers).status_code == 403
    monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS', ' http://localhost:18081, https://maintenance.example ')
    assert client.post('/api/auth/login', json=CREDENTIALS, headers=headers).status_code == 200
    assert client.put('/api/config', json={'title': 'bad'}, headers={'Origin': 'https://evil.test'}).status_code == 403
    assert client.put('/api/config', json={'title': 'good'}, headers={'Origin': ORIGIN}).status_code == 200

def test_wildcard_env_does_not_trust_arbitrary_host(client, monkeypatch):
    monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS', '*')
    assert client.post('/api/auth/login', json=CREDENTIALS, headers={'Origin': 'https://evil.test', 'Host': 'evil.test'}).status_code == 403
    assert client.post('/api/auth/login', json=CREDENTIALS, headers={'Origin': '*'}).status_code == 403

def test_online_login_preserves_rate_limit(client):
    for _ in range(10):
        assert client.post('/api/auth/login', json={**CREDENTIALS, 'password': 'bad'}, headers={'Origin': ORIGIN}).status_code == 401
    assert client.post('/api/auth/login', json=CREDENTIALS, headers={'Origin': ORIGIN}).status_code == 429

@pytest.mark.parametrize('new_password', [None, 'replacement-password-123'])
def test_account_update_verifies_password_and_revokes_sessions(client, new_password):
    headers={'Origin':ORIGIN}
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=headers).status_code==200
    payload={'currentPassword':'wrong','newUsername':'new-owner'}
    if new_password: payload['newPassword']=new_password
    assert client.post('/api/auth/password',json=payload,headers=headers).status_code==401
    assert client.get('/api/auth/session').json()['username']=='owner'
    payload['currentPassword']=CREDENTIALS['password']
    assert client.post('/api/auth/password',json=payload,headers=headers).status_code==200
    assert client.get('/api/auth/session').status_code==401
    assert client.post('/api/auth/login',json=CREDENTIALS,headers=headers).status_code==401
    assert client.post('/api/auth/login',json={'username':'new-owner','password':new_password or CREDENTIALS['password']},headers=headers).status_code==200
    assert client.get('/api/auth/session').json()['username']=='new-owner'
