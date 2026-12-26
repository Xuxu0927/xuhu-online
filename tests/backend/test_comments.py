import pytest
from cms_core.models import ArticleInput, validate_config
from cms_core.server import document, serialize, PUBLIC_KEYS

def test_article_comment_default_and_roundtrip(tmp_path):
    assert ArticleInput(id='old').model_dump()['commentsEnabled'] is True
    path=tmp_path/'old.md'
    path.write_text('old article',encoding='utf8')
    assert document(path,'post')['commentsEnabled'] is True
    data=ArticleInput(id='old',commentsEnabled=False,content='body').model_dump()
    path.write_text(serialize(data),encoding='utf8')
    assert document(path,'post')['commentsEnabled'] is False
    with pytest.raises(ValueError): ArticleInput(id='old',commentsEnabled='false')

def test_comment_page_dictionary_validation():
    assert 'commentPages' in PUBLIC_KEYS
    validate_config({'commentPages':{'posts':False,'about':True}})
    for value in [[],{'secret':True},{'home':'false'},{'music':1},None]:
        with pytest.raises(ValueError): validate_config({'commentPages':value})

def test_independent_comment_patch_preserves_other_columns(tmp_path):
    from fastapi.testclient import TestClient
    from cms_core.server import create_app
    from cms_core.auth import initialize_admin
    initialize_admin(tmp_path/'secrets','owner','long-enough-test-password')
    headers={'Origin':'http://testserver'}
    with TestClient(create_app(tmp_path/'content',tmp_path/'secrets','http://testserver')) as client:
        assert client.patch('/api/config',json={'commentPages':{'home':True}},headers=headers).status_code==401
        assert client.post('/api/auth/login',json={'username':'owner','password':'long-enough-test-password'},headers=headers).status_code==200
        assert client.put('/api/config',json={'commentPages':{'home':False,'music':True},'title':'Keep title'},headers=headers).status_code==200
        assert client.patch('/api/config',json={'commentPages':{'home':True}},headers=headers).status_code==200
        assert client.patch('/api/config',json={'commentPages':{'music':False}},headers=headers).status_code==200
        data=client.get('/api/config').json()['data']
        assert data['commentPages']=={'home':True,'music':False} and data['title']=='Keep title'
        assert client.patch('/api/config',json={'commentPages':{'home':'false'}},headers=headers).status_code==422
        assert client.patch('/api/config',json={'title':'other'},headers=headers).status_code==422
