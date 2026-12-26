from test_api import client, login
from cms_core.storage import atomic_write, write_json, read_json
from cms_core.server import serialize
import pytest

HEADERS={'Origin':'http://testserver'}

def setup_content(client):
    login(client)
    root=client.app.state.content
    write_json(root/'series.json',[{'id':value,'title':value,'articleIds':[]} for value in ['one','two']])
    value={'id':'sample','type':'post','title':'Title','content':'body ![](/uploads/articles/sample/'+('a'*32)+'.png)','description':'desc','date':'2026-01-01','tags':['tag'],'cover':'','mood':'happy','commentsEnabled':False}
    atomic_write(root/'posts/sample.md',serialize(value))
    write_json(root/'drafts/post-sample.json',{**value,'content':'unsaved'})
    return root,value

def move(client,series):
    return client.post('/api/series-membership',json={'articleId':'sample','seriesId':series},headers=HEADERS)

def test_move_roundtrip_draft_and_metadata(client):
    root,value=setup_content(client)
    assert move(client,'one').status_code==200
    assert client.get('/api/articles').json()['data']==[]
    chapter=client.get('/api/chapters/sample').json()['data']
    assert chapter=={**value,'type':'chapter','seriesId':'one'}
    assert read_json(root/'drafts/chapter-sample.json')['content']=='unsaved'
    assert not (root/'drafts/post-sample.json').exists()
    assert read_json(root/'post-redirects.json')['sample']=='/series/one/sample'
    assert move(client,'two').status_code==200
    groups=read_json(root/'series.json')
    assert groups[0]['articleIds']==[] and groups[1]['articleIds']==['sample']
    assert move(client,None).status_code==200
    assert client.get('/api/articles/sample').json()['data']==value
    assert read_json(root/'drafts/post-sample.json')['type']=='post'
    assert read_json(root/'post-redirects.json')=={}

def test_reject_collision_and_invalid_target(client):
    root,value=setup_content(client)
    before=(root/'posts/sample.md').read_bytes()
    assert move(client,'missing').status_code==422
    atomic_write(root/'chapters/sample.md',serialize({**value,'seriesId':'two'}))
    assert move(client,'one').status_code==409
    assert (root/'posts/sample.md').read_bytes()==before

def test_auth_origin_and_identifiers(client):
    assert move(client,'one').status_code==401
    setup_content(client)
    assert client.post('/api/series-membership',json={'articleId':'sample','seriesId':'one'},headers={'Origin':'https://evil.test'}).status_code==403
    assert client.post('/api/series-membership',json={'articleId':'../about','seriesId':'one'},headers=HEADERS).status_code==422

def test_transaction_rolls_back(client,monkeypatch):
    root,_=setup_content(client)
    import cms_core.series_membership as membership
    before={str(p.relative_to(root)):p.read_bytes() for p in root.rglob('*') if p.is_file()}
    original=membership.write_json
    def fail(path,value):
        if path.name=='post-redirects.json':raise OSError('disk failure')
        return original(path,value)
    monkeypatch.setattr(membership,'write_json',fail)
    assert move(client,'one').status_code==500
    for name,data in before.items():assert (root/name).read_bytes()==data
    assert not (root/'chapters/sample.md').exists()
    assert not (root/'drafts/chapter-sample.json').exists()

def test_media_and_unrelated_drafts_survive(client):
    root,value=setup_content(client)
    media=root/'uploads'/('a'*32+'.png')
    media.parent.mkdir(parents=True,exist_ok=True)
    media.write_bytes(b'untouched-media')
    write_json(root/'drafts/about-sample.json',{**value,'type':'about'})
    atomic_write(root/'posts/shared.md',serialize({**value,'id':'shared'}))
    assert move(client,'one').status_code==200
    assert media.read_bytes()==b'untouched-media'
    assert read_json(root/'drafts/about-sample.json')['type']=='about'
    assert (root/'posts/shared.md').exists()
    assert move(client,None).status_code==200
    assert media.read_bytes()==b'untouched-media'

def test_destination_draft_collision(client):
    root,value=setup_content(client)
    write_json(root/'drafts/chapter-sample.json',{**value,'type':'chapter','seriesId':'two'})
    assert move(client,'one').status_code==409
    assert (root/'posts/sample.md').exists()

def test_unicode_redirect(client):
    root,value=setup_content(client)
    atomic_write(root/'posts/中文.md',serialize({**value,'id':'中文'}))
    response=client.post('/api/series-membership',json={'articleId':'中文','seriesId':'one'},headers=HEADERS)
    assert response.status_code==200
    assert read_json(root/'post-redirects.json')['中文']=='/series/one/%E4%B8%AD%E6%96%87'
    assert client.post('/api/series-membership',json={'articleId':'中文','seriesId':None},headers=HEADERS).status_code==200
