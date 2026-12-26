import io
from PIL import Image
from test_media import media


def test_upload_variants_group_and_recycle(media):
    from cms_core.images import save_upload
    data = io.BytesIO()
    Image.new('RGBA', (1400, 700), (20, 40, 60, 80)).save(data, 'PNG')
    name = save_upload(media.root, data.getvalue())
    assert name.endswith('-r1400.webp')
    files = sorted((media.root / 'uploads').glob('*'))
    assert len(files) == 3
    assert sorted(Image.open(path).width for path in files) == [640, 960, 1400]
    assert Image.open(media.root / 'uploads' / name).mode == 'RGBA'
    uploads = [item for item in media.list()['data'] if item['source'] == 'upload']
    assert len(uploads) == 1
    identifier = uploads[0]['id']
    assert media.actions('recycle', [identifier])['success']
    assert not list((media.root / 'uploads').iterdir())
    assert media.actions('restore', [identifier])['success']
    assert len(list((media.root / 'uploads').iterdir())) == 3
    assert media.actions('recycle', [identifier])['success']
    assert media.actions('purge', [identifier])['success']
    assert media.list(view='trash')['total'] == 0


def test_small_upload_never_upscales(tmp_path):
    from cms_core.images import save_upload
    data = io.BytesIO()
    Image.new('RGB', (120, 900)).save(data, 'PNG')
    name = save_upload(tmp_path, data.getvalue())
    assert name.endswith('-r120.webp')
    assert len(list((tmp_path / 'uploads').iterdir())) == 1
    assert Image.open(tmp_path / 'uploads' / name).size == (120, 900)


def test_animation_preserved(tmp_path):
    from cms_core.images import save_upload
    data = io.BytesIO()
    Image.new('RGB', (20, 20), 'red').save(data, 'GIF', save_all=True,
        append_images=[Image.new('RGB', (20, 20), 'blue')], duration=100, loop=0)
    name = save_upload(tmp_path, data.getvalue())
    assert name.endswith('.gif')
    assert (tmp_path / 'uploads' / name).read_bytes() == data.getvalue()


def test_classified_variant_reference_protects_upload(media):
    from cms_core.images import save_upload
    from cms_core.storage import write_json
    data = io.BytesIO()
    Image.new('RGB', (1000, 500)).save(data, 'PNG')
    name = save_upload(media.root, data.getvalue())
    variant = name[:-5] + '-640.webp'
    write_json(media.root / 'albums.json', [{'id': 'one', 'photos': [
        {'url': '/uploads/articles/post-one/' + variant}]}])
    item = next(item for item in media.list()['data'] if item['source'] == 'upload')
    assert item['used']
    assert not media.actions('recycle', [item['id']])['success']


def test_overlarge_decode_is_rejected_before_full_load(tmp_path):
    import pytest
    from cms_core.images import save_upload
    data=io.BytesIO()
    Image.new('RGB',(4200,4000)).save(data,'PNG')
    with pytest.raises(ValueError,match='Invalid image'):save_upload(tmp_path,data.getvalue())
    assert not (tmp_path/'uploads').exists()
