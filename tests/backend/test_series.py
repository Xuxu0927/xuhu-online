from test_api import client,login

HEADERS={'Origin':'http://testserver'}
def publish(client,identifier):
    payload={'id':identifier,'type':'chapter','seriesId':'communications','title':identifier,'content':'body'}
    result=client.post('/api/operations',json={'operations':[{'operationId':'series-test-'+identifier,'kind':'publish','resourceId':identifier,'payload':payload}]},headers=HEADERS)
    assert result.json()['success']

def test_series_roundtrip_order_membership_and_remove_only_group(client):
    assert client.get('/api/collections/series').status_code==401
    login(client)
    client.put('/api/collections/series',json=[{'id':'communications','title':'通信原理','articleIds':[]}],headers=HEADERS)
    publish(client,'one');publish(client,'two')
    series=[{'id':'communications','title':'通信原理','description':'按章节阅读','cover':'/images/site/lake.webp','articleIds':['two','one']}]
    result=client.put('/api/collections/series',json=series,headers=HEADERS)
    assert result.status_code==200
    saved=client.get('/api/collections/series').json()['data']
    assert saved[0]['articleIds']==['two','one']
    assert client.put('/api/collections/series',json=[],headers=HEADERS).status_code==422
    for identifier in ['one','two']:assert client.delete('/api/chapters/'+identifier,headers=HEADERS).status_code==200
    assert client.put('/api/collections/series',json=[],headers=HEADERS).status_code==200
    assert client.get('/api/articles').json()['data']==[]

def test_series_rejects_invalid_ids_duplicates_unknown_articles_and_unsafe_cover(client):
    login(client)
    client.put('/api/collections/series',json=[{'id':'communications','title':'通信原理','articleIds':[]}],headers=HEADERS)
    publish(client,'one')
    valid={'id':'communications','title':'专栏','articleIds':['one']}
    assert client.put('/api/collections/series',json=[valid],headers=HEADERS).status_code==200
    for invalid in [[{**valid,'id':'../escape'}],[valid,valid],[{**valid,'articleIds':['one','one']}],[{**valid,'articleIds':['missing']}],[{**valid,'articleIds':['../../escape']}],[{**valid,'cover':'javascript:alert(1)'}],[{**valid,'title':''}],[{**valid,'unknown':True}]]:
        assert client.put('/api/collections/series',json=invalid,headers=HEADERS).status_code==422
        assert client.get('/api/collections/series').json()['data'][0]['articleIds']==['one']

def test_series_cover_is_protected_by_media_references(client):
    import io
    from PIL import Image
    login(client)
    content=io.BytesIO();Image.new('RGB',(10,10),'blue').save(content,format='PNG')
    url=client.post('/api/uploads',files={'file':('cover.png',content.getvalue(),'image/png')},headers=HEADERS).json()['url']
    assert client.put('/api/collections/series',json=[{'id':'study','title':'学习','cover':url,'articleIds':[]}],headers=HEADERS).status_code==200
    item=next(item for item in client.get('/api/media').json()['data'] if item['url']==url)
    assert item['used'] and any(ref['section']=='series' for ref in item['refs'])
    response=client.post('/api/media/actions',json={'action':'recycle','ids':[item['id']]},headers=HEADERS)
    assert not response.json()['results'][0]['success']
