from pathlib import Path
import json
import pytest
from cms_core.storage import write_json

def seed(root):
    (root/'posts').mkdir(parents=True)
    body=''.join(f'# 第{n:02}章 标题{n}\n\n正文 {n} $x_{n}^2$\n\n' for n in range(1,14))
    raw='---\nid: communication-principles-complete\ntitle: 通信原理\ndate: "2026-10-15T12:00:00+08:00"\ntags: [通信原理]\n---\n\n'+body
    (root/'posts/communication-principles-complete.md').write_text(raw,encoding='utf8')
    (root/'posts/other.md').write_text('other unchanged',encoding='utf8')
    write_json(root/'series.json',[{'id':'study','title':'通信原理','cover':'/cover.webp','articleIds':['communication-principles-complete']}])
    return body

def test_split_preserves_chapter_body_and_series_metadata(tmp_path):
    from cms_core.chapter_migration import migrate_communications
    from cms_core.server import document
    root=tmp_path/'runtime/content';body=seed(root)
    result=migrate_communications(root,tmp_path/'backups')
    assert result['chapters']==13 and Path(result['backup']).is_file()
    group=json.loads((root/'series.json').read_text(encoding='utf8'))[0]
    assert group['id']=='study' and group['cover']=='/cover.webp'
    assert len(group['articleIds'])==13
    rebuilt=''.join(document(root/'chapters'/f'{identifier}.md','chapter')['content'] for identifier in group['articleIds'])
    assert rebuilt==body
    assert not (root/'posts/communication-principles-complete.md').exists()
    assert (root/'posts/other.md').read_text()=='other unchanged'
    assert json.loads((root/'post-redirects.json').read_text())['communication-principles-complete']=='/series/study'
    assert migrate_communications(root,tmp_path/'backups')['alreadyMigrated']

def test_migration_refuses_collisions_before_changing_content(tmp_path):
    from cms_core.chapter_migration import migrate_communications
    root=tmp_path/'content';seed(root)
    (root/'chapters').mkdir();(root/'chapters/communication-principles-01.md').write_text('existing')
    with pytest.raises(ValueError):migrate_communications(root,tmp_path/'backups')
    assert (root/'posts/communication-principles-complete.md').exists()
    assert (root/'chapters/communication-principles-01.md').read_text()=='existing'

def test_migration_rolls_back_files_and_index_on_write_failure(tmp_path,monkeypatch):
    import cms_core.chapter_migration as migration
    root=tmp_path/'runtime/content';seed(root)
    original=(root/'posts/communication-principles-complete.md').read_bytes()
    index=(root/'series.json').read_bytes()
    real=migration.write_json
    def fail(path,value):
        if path.name=='post-redirects.json':raise OSError('simulated disk failure')
        return real(path,value)
    monkeypatch.setattr(migration,'write_json',fail)
    with pytest.raises(OSError):migration.migrate_communications(root,tmp_path/'backups')
    assert (root/'posts/communication-principles-complete.md').read_bytes()==original
    assert (root/'series.json').read_bytes()==index
    assert not list((root/'chapters').glob('*.md'))
    assert len(list((tmp_path/'backups').glob('*.tar.gz')))==1
