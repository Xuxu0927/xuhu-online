import io
from PIL import Image
from test_api import client,login

def picture():
    data=io.BytesIO();Image.new('RGB',(160,90),'blue').save(data,format='PNG');return data.getvalue()

def test_article_upload_has_classified_url_and_delete_preserves_shared_files(client):
    login(client);headers={'Origin':'http://testserver'}
    upload=client.post('/api/uploads?category=articles&owner=article-one',files={'file':('本地照片.png',picture(),'image/png')},headers=headers)
    assert upload.status_code==200
    url=upload.json()['url'];assert url.startswith('/uploads/articles/article-one/')
    def publish(identifier,content):
        payload={'id':identifier,'type':'post','title':identifier,'content':content}
        result=client.post('/api/operations',json={'operations':[{'operationId':'publish-'+identifier,'kind':'publish','resourceId':identifier,'payload':payload}]},headers=headers)
        assert result.json()['success']
    publish('article-one',f'![照片]({url})');publish('article-two',f'![共享]({url})')
    client.delete('/api/articles/article-one',headers=headers)
    assert client.get('/api/media',params={'q':url.rsplit('/',1)[-1]}).json()['total']==1
    client.delete('/api/articles/article-two',headers=headers)
    assert client.get('/api/media',params={'q':url.rsplit('/',1)[-1]}).json()['total']==0
    assert client.get('/api/media?view=trash').json()['total']==0

def test_classified_upload_rejects_unsafe_owner(client):
    login(client)
    result=client.post('/api/uploads?category=articles&owner=../escape',files={'file':('a.png',picture(),'image/png')},headers={'Origin':'http://testserver'})
    assert result.status_code==422

def test_corrupt_png_returns_validation_error(client):
    import base64
    login(client)
    corrupt=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')
    result=client.post('/api/uploads',files={'file':('corrupt.png',corrupt,'image/png')},headers={'Origin':'http://testserver'})
    assert result.status_code==422
