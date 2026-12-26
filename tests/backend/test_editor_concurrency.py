from test_api import client, login

headers = {'Origin':'http://testserver'}

def test_editor_returns_draft_and_refuses_stale_save_or_publish(client):
    login(client)
    post={'id':'notes','type':'post','title':'Notes','content':'live','featured':False}

    def publish(data,version,operation):
        return client.post('/api/operations',headers=headers,json={'operations':[
            {'operationId':operation,'kind':'publish','resourceId':'notes','expectedVersion':version,'payload':data}
        ]}).json()['results'][0]

    def editor():
        return client.get('/api/drafts/notes?editor=true').json()

    assert publish(post,'new','first')['success']
    tab1=editor()
    tab2=editor()
    assert not tab1['hasDraft'] and tab1['data']['featured'] is False
    draft=dict(post,content='working',expectedVersion=tab1['version'])
    saved=client.post('/api/drafts',headers=headers,json=draft).json()
    reopened=editor()
    assert saved['version']==reopened['version']!=tab2['version']
    assert reopened['data']['content']=='working' and reopened['published']['content']=='live'
    assert 'expectedVersion' not in reopened['data']
    summary=client.get('/api/articles?summary=true').json()['data'][0]
    assert summary['hasDraft'] and 'content' not in summary
    draft_row=client.get('/api/drafts?summary=true').json()['data'][0]
    assert 'content' not in draft_row and draft_row['version']==saved['version']
    assert client.delete('/api/drafts/notes',params={'expectedVersion':tab2['version']},headers=headers).status_code==409
    assert client.post('/api/drafts',headers=headers,json=dict(draft,content='stale')).status_code==409
    assert publish(post,tab2['version'],'stale')['conflict']
    assert editor()['data']['content']=='working'
    assert publish(dict(post,content='final'),saved['version'],'final')['success']
    assert not editor()['hasDraft']
    assert client.post('/api/drafts',headers=headers,json=dict(draft,expectedVersion=saved['version'])).status_code==409
    assert editor()['data']['content']=='final'


def test_old_notes_without_tags_can_be_selected_in_series(client,tmp_path):
    login(client)
    folder=tmp_path/'content/posts'
    folder.mkdir(parents=True,exist_ok=True)
    for key,value in [('missing',''),('empty','tags: null\n'),('text','tags: example\n')]:
        (folder/(key+'.md')).write_text('---\ntitle: Title\n'+value+'---\n\nBody',encoding='utf8')
    rows=client.get('/api/articles?summary=true').json()['data']
    assert {r['id']:r['tags'] for r in rows if r['type']=='post'}=={'missing':[],'empty':[],'text':['example']}
    assert all('content' not in r for r in rows)
