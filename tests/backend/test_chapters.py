from test_api import client, login

HEADERS={'Origin':'http://testserver'}

def group(c, identifier='study'):
    assert c.put('/api/collections/series',json=[{'id':identifier,'title':'学习','articleIds':[]}],headers=HEADERS).status_code==200

def publish(c, data, op='chapter-publish'):
    return c.post('/api/operations',json={'operations':[{'operationId':op,'kind':'publish','resourceId':data['id'],'payload':data}]},headers=HEADERS)

def test_chapter_drafts_publish_and_storage_are_independent(client):
    assert client.get('/api/chapters').status_code==401
    login(client);group(client)
    chapter={'id':'intro','type':'chapter','seriesId':'study','title':'第一章','content':'# 正文'}
    assert client.post('/api/drafts',json=chapter,headers=HEADERS).status_code==200
    assert client.get('/api/drafts').json()['data']==[]
    assert client.get('/api/drafts?type=chapter&seriesId=study').json()['data'][0]['id']=='intro'
    assert publish(client,chapter).json()['success']
    assert publish(client,chapter).json()['success']
    assert client.get('/api/articles').json()['data']==[]
    assert client.get('/api/drafts?type=chapter&seriesId=study').json()['data']==[]
    assert client.get('/api/chapters?seriesId=study').json()['data'][0]['title']=='第一章'
    assert client.get('/api/collections/series').json()['data'][0]['articleIds']==['intro']
    assert client.get('/api/articles/intro').status_code==404
    assert client.get('/api/chapters/intro?seriesId=other').status_code==404
    assert client.put('/api/collections/series',json=[],headers=HEADERS).status_code==422
    assert client.delete('/api/chapters/intro?seriesId=study',headers=HEADERS).status_code==200
    assert client.get('/api/collections/series').json()['data'][0]['articleIds']==[]
    assert client.put('/api/collections/series',json=[],headers=HEADERS).status_code==200

def test_chapters_require_existing_series_and_cannot_change_owner(client):
    login(client);group(client)
    chapter={'id':'one','type':'chapter','seriesId':'missing','title':'第一章','content':'body'}
    assert client.post('/api/drafts',json=chapter,headers=HEADERS).status_code==422
    assert not publish(client,chapter).json()['success']
    chapter['seriesId']='study'
    assert publish(client,chapter,'first').json()['success']
    assert client.put('/api/collections/series',json=[{'id':'study','title':'学习','articleIds':['one']},{'id':'other','title':'另一专栏','articleIds':[]}],headers=HEADERS).status_code==200
    assert not publish(client,{**chapter,'seriesId':'other'},'move').json()['success']
    assert client.post('/api/drafts',json={**chapter,'seriesId':'../escape'},headers=HEADERS).status_code==422
    # A normal post is not available for collection membership.
    assert publish(client,{'id':'post','type':'post','title':'普通文章'},'post').json()['success']
    assert client.put('/api/collections/series',json=[{'id':'study','title':'学习','articleIds':['post']}],headers=HEADERS).status_code==422

def test_chapter_images_protected_and_shared_media_survives_delete(client):
    import io
    from PIL import Image
    login(client);group(client)
    content=io.BytesIO();Image.new('RGB',(12,12),'red').save(content,format='PNG')
    response=client.post('/api/uploads?category=chapters&owner=one',files={'file':('pic.png',content.getvalue(),'image/png')},headers=HEADERS)
    assert response.status_code==200
    url=response.json()['url'];assert url.startswith('/uploads/chapters/one/')
    chapter={'id':'one','type':'chapter','seriesId':'study','title':'第一章','content':f'![图]({url})'}
    assert publish(client,chapter,'image').json()['success']
    item=next(x for x in client.get('/api/media').json()['data'] if x['url'].endswith(url.split('/')[-1]))
    assert any(ref['section']=='series' and ref['id']=='study' for ref in item['refs'])
    assert not client.post('/api/media/actions',json={'action':'recycle','ids':[item['id']]},headers=HEADERS).json()['success']
    assert publish(client,{'id':'post','type':'post','title':'共享','content':f'![图]({url})'},'shared').json()['success']
    assert client.delete('/api/chapters/one?seriesId=study',headers=HEADERS).json()['deletedImages']==0
    assert client.get('/api/media').json()['data'][0]['used']

def test_article_identity_cannot_be_published_as_two_types(client):
    login(client);group(client)
    assert publish(client,{'id':'same','type':'post','title':'普通文章','content':'post'},'normal').json()['success']
    assert not publish(client,{'id':'same','type':'chapter','seriesId':'study','title':'专栏章节','content':'chapter'},'independent').json()['success']
    assert client.get('/api/articles/same').json()['data']['content']=='post'
    assert client.get('/api/chapters/same').status_code==404

def test_stale_editor_cannot_recreate_previous_membership_type(client):
    login(client);group(client)
    post={'id':'moving','type':'post','title':'标题','content':'正文'}
    assert publish(client,post,'initial').json()['success']
    assert client.post('/api/series-membership',json={'articleId':'moving','seriesId':'study'},headers=HEADERS).status_code==200
    assert not publish(client,post,'stale-post').json()['success']
    assert client.post('/api/drafts',json=post,headers=HEADERS).status_code==409
    chapter=client.get('/api/chapters/moving').json()['data']
    assert client.post('/api/series-membership',json={'articleId':'moving','seriesId':None},headers=HEADERS).status_code==200
    assert not publish(client,chapter,'stale-chapter').json()['success']
    assert client.post('/api/drafts',json=chapter,headers=HEADERS).status_code==409
    assert publish(client,post,'fresh-post').json()['success']

def test_failed_series_index_write_restores_previous_chapter(client,monkeypatch):
    import pytest
    import cms_core.server as server
    login(client);group(client)
    chapter={'id':'one','type':'chapter','seriesId':'study','title':'第一章','content':'original'}
    assert publish(client,chapter,'original').json()['success']
    before=(client.app.state.content/'chapters/one.md').read_bytes()
    real=server.write_json
    def fail(path,value):
        if path.name=='series.json':raise OSError('disk failure')
        return real(path,value)
    monkeypatch.setattr(server,'write_json',fail)
    with pytest.raises(OSError):publish(client,{**chapter,'content':'changed'},'update')
    assert (client.app.state.content/'chapters/one.md').read_bytes()==before
