from test_api import client, login
from test_article_images import picture

headers={'Origin':'http://testserver'}
def test_protected_snapshots_pins_and_recovery(client):
    assert client.get('/api/revisions').status_code==401
    assert client.get('/api/insights').status_code==401
    login(client)
    assert client.get('/api/insights').json()['data']['diskTotal']>0
    url=client.post('/api/uploads?category=articles&owner=hello',files={'file':('img.png',picture(),'image/png')},headers=headers).json()['url']
    for version in ['first','second']:
        payload={'type':'post','id':'hello','pinned':True,'hidden':True,'title':version,'content':f'![photo]({url})'}
        result=client.post('/api/operations',headers=headers,json={'operations':[{'operationId':version,'resourceId':'hello','kind':'publish','payload':payload}]})
        assert result.json()['success']
    first=client.get('/api/revisions').json()['data'][0]
    assert first['title']=='first' and first['event']=='version'
    assert client.get('/api/articles/hello').json()['data']['hidden']
    assert client.delete('/api/articles/hello',headers=headers).status_code==200
    row=client.get('/api/revisions').json()['data'][0]
    assert row['event']=='deleted' and row['title']=='second'
    path='/api/revisions/'+row['token']
    assert client.post(path,headers=headers).json()['data']['pinned']
    assert client.get('/api/articles/hello').status_code==404
    assert client.get('/api/drafts/hello').json()['data']['title']=='second'
    assert client.get('/api/media',params={'q':url.rsplit('/',1)[-1]}).json()['total']==1
    assert client.post(path,headers=headers).status_code==409
    assert client.get('/api/revisions/bad').status_code==404
