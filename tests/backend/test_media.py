import io
import os
import pytest
from PIL import Image
from fastapi.testclient import TestClient
from cms_core.server import create_app
from cms_core.auth import initialize_admin
from cms_core.storage import write_json, read_json


@pytest.fixture
def media(tmp_path):
    from cms_core.media import MediaLibrary
    root=tmp_path/'content'; root.mkdir()
    manifest=tmp_path/'builtins.json'
    write_json(manifest,[{'url':'/images/site/avatar.webp','name':'Avatar','files':['/images/site/avatar.webp']}])
    return MediaLibrary(root,origins=['http://testserver'],manifest_path=manifest)


def photo(root,name='one.png'):
    path=root/'uploads'/name; path.parent.mkdir(exist_ok=True)
    Image.new('RGB',(32,24),'blue').save(path)
    return '/uploads/'+name


def test_inventory_groups_and_reference_categories(media):
    url=photo(media.root,'scenery-'+'a'*32+'.webp')
    photo(media.root,'scenery-'+'a'*32+'-640.webp')
    photo(media.root,'scenery-'+'a'*32+'-960.webp')
    (media.root/'uploads'/'song.mp3').write_bytes(b'audio')
    write_json(media.root/'site.json',{'siteUrl':'http://public.test:8080','avatarUrl':url,'uploadedMusic':[{'id':'track-one','title':'Song','cover':url}]})
    write_json(media.root/'drafts'/'post-d.json',{'id':'d','title':'Draft','content':f'![x](http://public.test:8080{url}?v=1)'})
    write_json(media.root/'albums.json',[{'id':'backgrounds','title':'Background','cover':url,'photos':[{'url':url}]}])
    data=media.list()['data']; item=next(x for x in data if x['url']==url)
    assert len([x for x in data if x['source']=='upload'])==1
    assert set(item['categories'])=={'site','music','drafts','albums'}
    assert len(item['refs'])==4 and item['used']
    assert next(ref for ref in item['refs'] if ref['section']=='music')['id']=='track-one'
    assert len(item['id'])==32 and item['thumbnail'].endswith('/preview')


def test_alias_external_and_multiple_document_references(media):
    url=photo(media.root)
    (media.root/'posts').mkdir()
    (media.root/'posts'/'one.md').write_text(f'---\ntitle: Post\ncover: {url}\n---\n<img src="{url}?cache=1"> ![x](https://external.test{url})',encoding='utf8')
    (media.root/'about.md').write_text(f'![x]({url})',encoding='utf8')
    write_json(media.root/'friends.json',[{'id':'friend','name':'Friend','avatar':'https://bu.dusays.com/2026/03/24/69c1e38ac1846.jpg'}])
    items=media.list()['data']
    assert len(next(x for x in items if x['url']==url)['refs'])==2
    assert next(x for x in items if x['url']=='/images/site/avatar.webp')['categories']==['friends']
    assert next(x for x in items if x['source']=='external')['url']=='https://external.test'+url


def test_live_reference_guard_and_invalid_scan(media):
    url=photo(media.root); item=next(x for x in media.list()['data'] if x['url']==url)
    write_json(media.root/'site.json',{'avatarUrl':url})
    result=media.actions('recycle',[item['id']])
    assert not result['success'] and (media.root/'uploads'/'one.png').exists()
    (media.root/'site.json').write_text('{invalid',encoding='utf8')
    assert not media.actions('recycle',[item['id']])['success']
    assert (media.root/'uploads'/'one.png').exists()


def test_group_recycle_restore_purge_digest_index(media):
    name='scenery-'+'b'*32+'.webp'; url=photo(media.root,name)
    photo(media.root,name.replace('.webp','-640.webp'))
    write_json(media.root/'scenery-index.json',{'digest':url})
    item=next(x for x in media.list()['data'] if x['url']==url)
    assert media.actions('recycle',[item['id']])['success']
    assert not list((media.root/'uploads').glob('*.webp'))
    assert read_json(media.root/'scenery-index.json')=={}
    assert media.list(view='trash')['data'][0]['url']==url
    preview=media.preview(item['id'])
    assert preview.exists()
    assert media.actions('restore',[item['id']])['success']
    assert read_json(media.root/'scenery-index.json')=={'digest':url}
    assert media.actions('recycle',[item['id']])['success']
    assert media.actions('purge',[item['id']])['success']
    assert not preview.exists()
    assert media.list(view='trash')['total']==0


def test_restore_conflicts_and_trash_references(media):
    url=photo(media.root); item=next(x for x in media.list()['data'] if x['url']==url)
    assert not media.actions('purge',[item['id']])['success']
    assert media.actions('recycle',[item['id']])['success']
    photo(media.root)
    assert not media.actions('restore',[item['id']])['success']
    write_json(media.root/'site.json',{'avatarUrl':url})
    assert not media.actions('purge',[item['id']])['success']


def test_album_removal_does_not_delete_or_remove_other_refs(media):
    url=photo(media.root); second=photo(media.root,'two.png')
    write_json(media.root/'albums.json',[{'id':'a','title':'A','cover':url,'photos':[{'url':url},{'url':second}]}])
    write_json(media.root/'site.json',{'avatarUrl':url})
    item=next(x for x in media.list()['data'] if x['url']==url)
    assert media.actions('removeAlbum',[item['id']])['success']
    album=read_json(media.root/'albums.json')[0]
    assert album['cover']==second and album['photos']==[{'url':second}]
    assert (media.root/'uploads'/'one.png').exists()
    assert not media.actions('recycle',[item['id']])['success']


def test_move_failure_rolls_back_group(media,monkeypatch):
    url=photo(media.root,'scenery-'+'c'*32+'.webp')
    photo(media.root,'scenery-'+'c'*32+'-640.webp')
    item=next(x for x in media.list()['data'] if x['url']==url)
    original=os.replace; calls=[]
    def fail_second(src,dst):
        if str(src).endswith('.webp'):
            calls.append(src)
            if len(calls)==2: raise OSError('simulated move failure')
        return original(src,dst)
    monkeypatch.setattr(os,'replace',fail_second)
    assert not media.actions('recycle',[item['id']])['success']
    assert len(list((media.root/'uploads').glob('*.webp')))==2
    assert media.list(view='trash')['total']==0


def test_metadata_pagination_and_readonly(media):
    url=photo(media.root); item=next(x for x in media.list()['data'] if x['url']==url)
    media.update(item['id'],'Blue sky',['landscape'])
    assert media.list(q='landscape')['total']==1
    assert media.list(page=2,page_size=1)['pageSize']==1
    builtin=next(x for x in media.list()['data'] if x['source']=='builtin')
    assert not media.actions('recycle',[builtin['id']])['success']
    with pytest.raises(ValueError):media.update('../escape','Bad',[])


def test_api_auth_origin_validation_and_preview(tmp_path):
    initialize_admin(tmp_path/'secrets','owner','long-enough-test-password')
    app=create_app(tmp_path/'content',tmp_path/'secrets',admin_origin='http://testserver')
    photo(tmp_path/'content')
    with TestClient(app) as client:
        assert client.get('/api/media').status_code==401
        assert client.get('/api/media/'+'a'*32+'/preview').status_code==401
        client.post('/api/auth/login',json={'username':'owner','password':'long-enough-test-password'},headers={'Origin':'http://testserver'})
        item=next(x for x in client.get('/api/media').json()['data'] if x['source']=='upload')
        assert client.get(item['thumbnail']).headers['content-type']=='image/webp'
        assert client.post('/api/media/actions',json={'action':'recycle','ids':[item['id']]},headers={'Origin':'http://evil.test'}).status_code==403
        assert client.patch('/api/media/'+item['id'],json={'name':'Nice','tags':['blue']},headers={'Origin':'http://testserver'}).status_code==200
        assert client.post('/api/media/actions',json={'action':'recycle','ids':['../bad']},headers={'Origin':'http://testserver'}).status_code==422
        assert client.get('/api/media?pageSize=10000').status_code==422


def test_same_host_different_port_is_external_and_extensionless_cover(media):
    url=photo(media.root)
    write_json(media.root/'site.json',{'siteUrl':'http://public.test:8080','bgImages':['http://public.test'+url], 'uploadedMusic':[{'cover':'https://covers.test/image?id=1'}]})
    items=media.list()['data']
    assert not next(x for x in items if x['url']==url)['used']
    assert next(x for x in items if x['url']=='http://public.test'+url)['source']=='external'
    assert next(x for x in items if x['url']=='https://covers.test/image?id=1')['categories']==['music']


def test_metadata_failure_rolls_back_files_and_digest(media,monkeypatch):
    from cms_core import media as module
    url=photo(media.root); write_json(media.root/'scenery-index.json',{'digest':url})
    item=next(x for x in media.list()['data'] if x['url']==url)
    original=module.write_json
    def fail_metadata(path,value):
        if path.name=='.media.json':raise OSError('simulated metadata failure')
        return original(path,value)
    monkeypatch.setattr(module,'write_json',fail_metadata)
    assert not media.actions('recycle',[item['id']])['success']
    assert (media.root/'uploads'/'one.png').exists()
    assert read_json(media.root/'scenery-index.json')=={'digest':url}


def test_tampered_trash_paths_never_touch_outside_file(media):
    from cms_core.media import media_id
    url=photo(media.root); identifier=media_id('upload',url)
    outside=media.root.parent/'outside.png'; outside.write_bytes(b'protected')
    item=next(x for x in media.list()['data'] if x['url']==url)
    write_json(media.root/'.media.json',{'items':{},'trash':{identifier:{'item':item,'files':['../../../outside.png'],'recycledAt':'2026-10-14'}}})
    assert not media.actions('purge',[identifier])['success']
    assert outside.read_bytes()==b'protected'


def test_symlink_uploads_and_scan_are_guarded(media):
    outside=media.root.parent/'outside';outside.mkdir()
    photo(outside)
    try:(media.root/'uploads').symlink_to(outside/'uploads',target_is_directory=True)
    except OSError:pytest.skip('Windows account does not permit symlinks')
    with pytest.raises(ValueError):media.list()


def test_bounded_preview_rejects_oversized_dimensions(media,monkeypatch):
    from cms_core import media as module
    url=photo(media.root);item=next(x for x in media.list()['data'] if x['url']==url)
    real_open=module.Image.open
    def oversized(path):
        image=real_open(path);image._size=(10000,10000);return image
    monkeypatch.setattr(module.Image,'open',oversized)
    with pytest.raises(ValueError,match='上限'):media.preview(item['id'])
