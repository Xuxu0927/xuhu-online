import pytest
from fastapi.testclient import TestClient
from cms_core.main import create_app
from cms_core.auth import initialize_admin
from cms_core.models import validate_config


@pytest.mark.parametrize('value',[None,True,1,[],{},'','serif','default','Times New Roman'])
def test_default_font_rejects_noncanonical_choices(value):
    with pytest.raises(ValueError,match='Invalid default font'):
        validate_config({'defaultFont':value})


def test_default_font_is_saved_and_returned_through_config_api(tmp_path):
    initialize_admin(tmp_path/'secrets','owner','long-enough-test-password')
    with TestClient(create_app(tmp_path/'content',tmp_path/'secrets',admin_origin='http://testserver')) as client:
        headers={'Origin':'http://testserver'}
        assert client.post('/api/auth/login',json={'username':'owner','password':'long-enough-test-password'},headers=headers).status_code==200
        for value in ['source-han','system','song','kai']:
            assert client.put('/api/config',json={'defaultFont':value},headers=headers).status_code==200
            assert client.get('/api/config').json()['data']['defaultFont']==value
        assert client.put('/api/config',json={'defaultFont':'missing-font'},headers=headers).status_code==422
        assert client.get('/api/config').json()['data']['defaultFont']=='kai'
