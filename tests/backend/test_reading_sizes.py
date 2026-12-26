import pytest
from fastapi.testclient import TestClient

from cms_core.auth import initialize_admin
from cms_core.main import create_app
from cms_core.models import validate_config

SIZES = {'desktopBodyPx': 16, 'desktopEquationPx': 30, 'mobileBodyPx': 23, 'mobileEquationPx': 17}


@pytest.mark.parametrize('bad', [None, True, '20', 15, 31, 20.5, [], {}])
def test_reading_sizes_accept_only_integer_pixels(bad):
    for key in SIZES:
        with pytest.raises(ValueError, match='Reading size'):
            validate_config({key: bad})


def test_reading_sizes_roundtrip_and_reject_invalid_changes(tmp_path):
    initialize_admin(tmp_path/'secrets', 'owner', 'long-enough-test-password')
    origin = 'http://testserver'
    with TestClient(create_app(tmp_path/'content', tmp_path/'secrets', admin_origin=origin)) as client:
        client.headers.update({'Origin':origin})
        assert client.post('/api/auth/login', json={'username':'owner','password':'long-enough-test-password'}).status_code == 200
        assert client.put('/api/config', json={'title':'旧设置'}).status_code == 200
        assert client.put('/api/config', json=SIZES).status_code == 200
        assert client.put('/api/config', json={'desktopBodyPx':20, 'mobileBodyPx':31}).status_code == 422
        assert client.get('/api/config').json()['data'] == {'title':'旧设置', **SIZES}
        assert client.put('/api/config', json={'mobileEquationPx':30}).status_code == 200
        assert client.get('/api/config').json()['data'] == {'title':'旧设置', **SIZES, 'mobileEquationPx':30}
