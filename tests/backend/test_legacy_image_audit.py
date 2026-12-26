import importlib.util
from pathlib import Path
import sys
import io
import json
import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'my-blog-manager'))
spec = importlib.util.spec_from_file_location('legacy_audit', ROOT / 'scripts/audit-legacy-images.py')
a = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)


def test_audit_stages_only_public_legacy_images_preserving_sources(tmp_path):
    content = tmp_path / 'content'
    (content / 'uploads').mkdir(parents=True)
    (content / 'posts').mkdir()
    name = 'a' * 32 + '.png'
    photo = content / 'uploads' / name
    Image.new('RGB', (1200, 800), 'red').save(photo)
    source = photo.read_bytes()
    article = content / 'posts/one.md'
    article.write_text('![photo](/uploads/' + name + ')', encoding='utf8')
    text = article.read_bytes()
    (content / 'private.json').write_text(json.dumps({'url': '/uploads/' + 'b'*32 + '.png'}))
    preview = a.audit(content)
    assert len(preview['images']) == 1
    assert preview['images'][0]['status'] == 'eligible'
    stage = tmp_path / 'stage'
    result = a.audit(content, stage)
    assert result['images'][0]['status'] == 'staged'
    assert '-r1200.webp' in result['images'][0]['stagedUrl']
    assert len(list((stage / 'uploads').glob('*.webp'))) == 3
    assert photo.read_bytes() == source and article.read_bytes() == text
    assert not result['liveReferencesChanged']
    assert (stage / 'migration-manifest.json').is_file()
    with pytest.raises(ValueError):
        a.audit(content, content / 'stage')
    with pytest.raises(ValueError):
        a.audit(content, stage)


def test_animated_legacy_image_is_skipped(tmp_path):
    content = tmp_path / 'content'
    (content / 'uploads').mkdir(parents=True)
    name = 'a'*32 + '.webp'
    Image.new('RGB', (10, 10), 'red').save(content / 'uploads' / name, save_all=True, append_images=[Image.new('RGB', (10, 10), 'blue')], duration=100, loop=0)
    (content / 'site.json').write_text(json.dumps({'image': '/uploads/' + name}))
    result = a.audit(content)
    assert result['images'][0]['status'] == 'skipped'


def setup_staged(tmp_path):
    content = tmp_path / 'content'
    (content / 'uploads').mkdir(parents=True)
    (content / 'posts').mkdir()
    name = 'b'*32 + '.png'
    Image.new('RGB', (1000, 500), 'blue').save(content / 'uploads' / name)
    (content / 'posts/one.md').write_text('![one](/uploads/articles/owner/' + name + ') ![ext](https://evil.invalid/uploads/' + name + ')', encoding='utf8')
    (content / 'site.json').write_text(json.dumps({'cover': 'https://xuhu.online/uploads/' + name + '?v=1'}))
    stage = tmp_path / 'stage'
    manifest = a.audit(content, stage)
    return content, stage, name, manifest


def test_activation_shared_references_preserves_prefix_host_originals_and_idempotence(tmp_path):
    content, stage, old, manifest = setup_staged(tmp_path)
    before = (content / 'posts/one.md').read_bytes()
    new = manifest['images'][0]['stagedUrl'].split('/')[-1]
    result = a.activate(content, stage)
    assert result['images'] == 1 and len(result['changedTextFiles']) == 2
    assert (content / 'uploads' / old).is_file()
    assert (content / 'uploads' / new).is_file()
    assert '/uploads/articles/owner/' + new in (content / 'posts/one.md').read_text()
    assert 'https://evil.invalid/uploads/' + old in (content / 'posts/one.md').read_text()
    assert 'https://xuhu.online/uploads/' + new + '?v=1' in (content / 'site.json').read_text()
    assert (stage / 'text-backups/posts/one.md').read_bytes() == before
    assert a.activate(content, stage) == result


def test_activation_aborts_on_text_or_image_hash_race(tmp_path):
    content, stage, old, manifest = setup_staged(tmp_path)
    (content / 'site.json').write_text('{}')
    with pytest.raises(ValueError, match='changed since staging'):
        a.activate(content, stage)
    assert not (stage / 'text-backups').exists()


def test_activation_rolls_back_every_text_on_write_failure(tmp_path):
    content, stage, old, manifest = setup_staged(tmp_path)
    originals = {path: path.read_bytes() for path in [content / 'site.json', content / 'posts/one.md']}
    calls = []
    def fail_second(path, text):
        calls.append(path)
        a.atomic_write(path, text)
        if len(calls) == 2:
            raise OSError('injected write failure')
    with pytest.raises(OSError, match='injected'):
        a.activate(content, stage, writer=fail_second)
    assert all(path.read_bytes() == data for path, data in originals.items())
    assert not (stage / 'activation.json').exists()
    assert (content / 'uploads' / old).is_file()


@pytest.mark.parametrize('target', ['source', 'staged'])
def test_activation_aborts_on_image_hash_race(tmp_path, target):
    content, stage, old, manifest = setup_staged(tmp_path)
    path = content / 'uploads' / old if target == 'source' else stage / 'uploads' / manifest['images'][0]['stagedUrl'].split('/')[-1]
    path.write_bytes(path.read_bytes() + b'changed')
    with pytest.raises(ValueError, match='changed since staging'):
        a.activate(content, stage)
    assert not (stage / 'text-backups').exists()
