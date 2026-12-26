import io
import zipfile
from PIL import Image
from cms_core.images import import_scenery, merge_background_album

def picture():
    output=io.BytesIO()
    Image.new('RGB',(2400,1200),'skyblue').save(output,'JPEG')
    return output.getvalue()

def test_normalize_and_deduplicate(tmp_path):
    first=import_scenery(tmp_path,picture(),'photo.jpg')
    second=import_scenery(tmp_path,picture(),'another.jpg')
    assert first['added']==1 and second['added']==0
    assert len(first['photos'])==1
    assert len(list((tmp_path/'uploads').glob('*.webp')))==3
    assert first['photos'][0]['url']==second['photos'][0]['url']
    with Image.open(tmp_path/'uploads'/first['photos'][0]['url'].split('/')[-1]) as saved:
        assert saved.size==(1920,960)

def test_zip_traversal_is_not_extracted_and_invalid_files_are_reported(tmp_path):
    output=io.BytesIO()
    with zipfile.ZipFile(output,'w') as archive:
        archive.writestr('../../escape.jpg',picture())
        archive.writestr('nested/good.jpg',picture())
        archive.writestr('bad.png',b'bad')
        archive.writestr('instructions.txt',b'ignore me')
    result=import_scenery(tmp_path,output.getvalue(),'photos.zip')
    assert result['added']==1 and len(result['errors'])==2
    assert not (tmp_path.parent/'escape.jpg').exists()

def test_background_album_merge_preserves_other_content(tmp_path):
    from cms_core.storage import write_json, read_json
    write_json(tmp_path/'albums.json',[{'id':'other','title':'My photos','photos':[]}])
    merge_background_album(tmp_path,[{'url':'/images/backgrounds/scenery-001-abcdef12.webp','caption':'背景 001'}])
    merge_background_album(tmp_path,[{'url':'/images/backgrounds/scenery-001-abcdef12.webp','caption':'背景 001'}])
    albums=read_json(tmp_path/'albums.json')
    assert albums[0]['id']=='other'
    assert albums[1]['title']=='背景' and len(albums[1]['photos'])==1

def test_already_prepared_original_reuses_existing_static_asset(tmp_path):
    import hashlib
    from cms_core.storage import write_json
    original=picture();url='/images/backgrounds/scenery-001-abcdef12.webp'
    write_json(tmp_path/'scenery-index.json',{hashlib.sha256(original).hexdigest():url})
    result=import_scenery(tmp_path,original,'same.jpg')
    assert result['photos'][0]['url']==url
    assert not (tmp_path/'uploads').exists()

def test_corrupt_png_checksum_does_not_abort_other_zip_photos(tmp_path):
    png=io.BytesIO();Image.new('RGB',(20,20),'red').save(png,'PNG')
    corrupted=bytearray(png.getvalue());corrupted[corrupted.find(b'IDAT')+4]^=1
    archive_data=io.BytesIO()
    with zipfile.ZipFile(archive_data,'w') as archive:
        archive.writestr('bad.png',corrupted)
        archive.writestr('good.jpg',picture())
    result=import_scenery(tmp_path,archive_data.getvalue(),'photos.zip')
    assert result['added']==1 and len(result['errors'])==1
