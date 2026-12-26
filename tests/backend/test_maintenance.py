import importlib.util
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import tarfile
import subprocess
import pytest
from contextlib import contextmanager

spec = importlib.util.spec_from_file_location('maintenance', Path(__file__).resolve().parents[2] / 'deploy/maintenance.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def test_retention_only_removes_old_recognized_archives_and_keeps_seven(tmp_path):
    directory = tmp_path / 'backups'
    directory.mkdir()
    for index in range(17):
        path = directory / f'daily-202601{index + 1:02}T000000Z.tar.gz'
        path.write_bytes(b'archive')
        os.utime(path, (index, index))
    unknown = directory / 'precious.tar.gz'
    unknown.write_bytes(b'preserve')
    assert len(m.cleanup(tmp_path, now=86400 * 60)['expiredArchives']) == 3
    assert len(list(directory.iterdir())) == 18
    m.cleanup(tmp_path, apply=True, now=86400 * 60)
    assert len(list(directory.iterdir())) == 15
    assert unknown.exists()


def test_snapshot_rotation_preserves_four_completed_weeks_before_deleting_daily_files(tmp_path):
    directory = tmp_path / 'backups'
    directory.mkdir()
    start = dt.datetime(2026, 11, 2, 0, tzinfo=dt.timezone.utc)
    for day in range(44):
        stamp = start + dt.timedelta(days=day)
        path = directory / stamp.strftime('daily-%Y%m%dT%H%M%SZ.tar.gz')
        payload = stamp.isoformat().encode()
        path.write_bytes(payload)
        path.with_suffix('.gz.sha256').write_text(hashlib.sha256(payload).hexdigest() + '  ' + path.name)
    now = (start + dt.timedelta(days=44)).timestamp()
    preview = m.cleanup(tmp_path, now=now)
    assert len(preview['keptDaily']) == 14
    assert len(preview['weeklyPromotions']) == 4
    assert not list(directory.glob('weekly-*.tar.gz'))
    expected = {name: (directory / source).read_bytes() for name, source in preview['weeklyPromotions'].items()}
    m.cleanup(tmp_path, apply=True, now=now)
    assert len(list(directory.glob('daily-*.tar.gz'))) == 14
    assert {path.name: path.read_bytes() for path in directory.glob('weekly-*.tar.gz')} == expected
    assert not m.cleanup(tmp_path, now=now)['expiredArchives']


def test_weekly_promotion_refuses_mismatched_source_before_daily_deletion(tmp_path):
    directory = tmp_path / 'backups'
    directory.mkdir()
    latest = directory / 'daily-20261206T000000Z.tar.gz'
    latest.write_bytes(b'corrupt archive')
    latest.with_suffix('.gz.sha256').write_text('0' * 64)
    with pytest.raises(ValueError, match='checksum failed'):
        m.cleanup(tmp_path, apply=True, now=dt.datetime(2026, 12, 8, tzinfo=dt.timezone.utc).timestamp())
    assert latest.exists()


def test_backup_includes_private_files_and_valid_checksum(tmp_path):
    for folder in ['backups', 'runtime/content', 'runtime/secrets', 'deploy']:
        (tmp_path / folder).mkdir(parents=True, exist_ok=True)
    (tmp_path / 'runtime/content/article.md').write_text('hello')
    (tmp_path / 'runtime/secrets/session.json').write_text('secret')
    (tmp_path / 'deploy/.env').write_text('PRIVATE=secret')
    held = []
    @contextmanager
    def locks(root):
        held.append(True)
        try:
            yield
        finally:
            held.pop()
    original_open = m.tarfile.open
    def checked_open(*args, **kwargs):
        assert bool(held) == (kwargs.get('mode') == 'w:gz')
        return original_open(*args, **kwargs)
    from unittest.mock import patch
    with patch.object(m.tarfile, 'open', checked_open):
        archive = m.backup(tmp_path, lock_context=locks)
    with tarfile.open(archive) as saved:
        assert saved.extractfile('runtime/secrets/session.json').read() == b'secret'
        assert saved.extractfile('deploy/.env').read() == b'PRIVATE=secret'
    assert archive.with_suffix('.gz.sha256').is_file()
    assert not list((tmp_path / 'backups').glob('*.partial'))


def test_offsite_requires_destination_and_never_disables_host_validation(tmp_path):
    with pytest.raises(ValueError):
        m.offsite(tmp_path / 'backup.tar.gz', None, None, None)
    with pytest.raises(ValueError):
        m.offsite(tmp_path / 'backup.tar.gz', 'user@host:/tmp;evil', 'key', 'hosts')
    calls = []
    m.offsite(tmp_path / 'backup.tar.gz', 'user@host:/private', 'key', 'hosts', calls.append)
    assert 'StrictHostKeyChecking=yes' in calls[0]


def test_recovery_requires_three_samples_and_limits_attempts(tmp_path):
    (tmp_path / 'backups').mkdir()
    calls = []
    def runner(args):
        calls.append(args)
        if args[:2] == ['docker', 'inspect']:
            return json.dumps({'Health': {'Status': 'unhealthy'}})
        if 'ps' in args:
            return 'container-' + args[-1]
        return ''
    assert m.recover(tmp_path, True, runner, 1000)['restart'] == []
    assert m.recover(tmp_path, True, runner, 1300)['restart'] == []
    assert m.recover(tmp_path, True, runner, 1600)['restart'] == ['api', 'web']
    for now in [1900, 2200, 2500]:
        result = m.recover(tmp_path, True, runner, now)
    assert result['restart'] == ['api', 'web']
    for now in [2800, 3100, 3400, 4300]:
        assert m.recover(tmp_path, True, runner, now)['restart'] == []
    assert sum('restart' in call for call in calls) == 4


def test_recovery_preview_does_not_write_or_restart(tmp_path):
    (tmp_path / 'backups').mkdir()
    def runner(args):
        if 'ps' in args:
            return 'container'
        return json.dumps({'Health': {'Status': 'unhealthy'}})
    m.recover(tmp_path, runner=runner)
    assert not (tmp_path / 'backups/maintenance-recovery.json').exists()


def test_image_plan_protects_verified_and_container_images(tmp_path):
    (tmp_path / 'deploy').mkdir()
    (tmp_path / 'deploy/.release-state.json').write_text(json.dumps({'stable': {'api': 'id3'}, 'previous': {'api': 'id4'}}))
    def runner(args):
        if args[:3] == ['docker', 'ps', '-aq']:
            return 'container'
        if args[:2] == ['docker', 'inspect']:
            return json.dumps('id5')
        if args[:3] == ['docker', 'image', 'ls']:
            return '\n'.join(json.dumps({'Repository': 'xhblogs-api', 'Tag': f'candidate-{index:012x}', 'ID': 'id' + str(index)}) for index in range(7))
        identifier = args[-1]
        if ':current' in identifier or ':previous' in identifier:
            raise subprocess.CalledProcessError(1, args)
        index = int(identifier[2:])
        return json.dumps([{'Id': identifier, 'Created': f'2020-01-{10-index:02}T00:00:00.000000000Z'}])
    result = m.image_plan(tmp_path, runner, now=86400 * 20000)
    assert result['imageReviewCandidates'] == ['xhblogs-api:candidate-000000000006']
    assert result['imagesRemoved'] == 0


def test_healthy_sample_resets_consecutive_failures(tmp_path):
    (tmp_path / 'backups').mkdir()
    (tmp_path / 'backups/maintenance-recovery.json').write_text(json.dumps({'api': {'failures': 2, 'attempts': []}}))
    def runner(args):
        if 'ps' in args:
            return 'container'
        return json.dumps({'Health': {'Status': 'healthy'}})
    assert m.recover(tmp_path, True, runner)['restart'] == []
    assert json.loads((tmp_path / 'backups/maintenance-recovery.json').read_text())['api']['failures'] == 0


def test_retention_protects_current_release_source_backup_and_categories(tmp_path):
    directory = tmp_path / 'backups'
    directory.mkdir()
    (tmp_path / 'deploy').mkdir()
    (tmp_path / 'deploy/.release-state.json').write_text(json.dumps({'release': 'current-release'}))
    protected = 'source-20260101.source-backup.tar.gz'
    (directory / 'source-20260101.tar.status.json').write_text(json.dumps({'success': True, 'release': 'current-release', 'sourceBackup': '/opt/xhblogs/backups/' + protected}))
    for index in range(10):
        path = directory / f'source-202601{index + 1:02}.source-backup.tar.gz'
        path.write_bytes(b'archive')
        os.utime(path, (index, index))
    daily = directory / 'daily-20260101T000000Z.tar.gz'
    daily.write_bytes(b'archive')
    os.utime(daily, (0, 0))
    result = m.cleanup(tmp_path, now=86400 * 60)
    assert len(result['expiredArchives']) == 2
    assert protected not in result['expiredArchives']
    assert daily.name not in result['expiredArchives']


def test_source_rotation_preserves_current_and_rollback_candidates(tmp_path):
    directory = tmp_path / 'backups'
    directory.mkdir()
    (tmp_path / 'deploy').mkdir()
    releases = {'candidate-000000000001': 'sha256:one', 'candidate-000000000002': 'sha256:two',
                'candidate-000000000003': 'sha256:three'}
    (tmp_path / 'deploy/.release-state.json').write_text(json.dumps({
        'stable': {'web': 'sha256:three'}, 'previous': {'web': 'sha256:two'}}))
    def docker_images(_):
        return '\n'.join(json.dumps({'Tag': tag, 'ID': image}) for tag, image in releases.items())
    protected = m.protected_source_releases(tmp_path, docker_images)
    assert protected == set(list(releases)[1:])
    for day, release in enumerate(releases, 1):
        stamp = f'2026010{day}T000000Z-test'
        (directory / f'source-{stamp}.tar.status.json').write_text(json.dumps({
            'success': True, 'release': release, 'sourceBackup': f'source-{stamp}.tar.source-backup.tar.gz'}))
        for name in [f'source-{stamp}.tar.source-backup.tar.gz', f'prebuilt-web-{stamp}.tar.gz',
                     f'source-{stamp}.tar.gz', f'pre-{release}.tar.gz']:
            path = directory / name
            path.touch()
            os.utime(path, (0, 0))
    expired = m.cleanup(tmp_path, now=86400*60, keep=0, protected_releases=protected)['expiredArchives']
    assert set(expired) == {'source-20260101T000000Z-test.tar.source-backup.tar.gz',
                            'prebuilt-web-20260101T000000Z-test.tar.gz',
                            'source-20260101T000000Z-test.tar.gz', 'pre-candidate-000000000001.tar.gz'}


def test_candidate_apply_removes_only_explicit_old_tag(tmp_path):
    (tmp_path / 'deploy').mkdir()
    (tmp_path / 'deploy/.release-state.json').write_text(json.dumps({'stable': {}, 'previous': {}}))
    calls = []
    def runner(args):
        calls.append(args)
        if args[:3] == ['docker', 'ps', '-aq']:
            return ''
        if args[:3] == ['docker', 'image', 'ls']:
            return '\n'.join(json.dumps({'Repository': 'xhblogs-api', 'Tag': f'candidate-{i:012x}', 'ID': 'id' + str(i)}) for i in range(5))
        if args[:3] == ['docker', 'image', 'rm']:
            return ''
        value = args[-1]
        if value.endswith((':current', ':previous')):
            raise subprocess.CalledProcessError(1, args)
        index = int(value[-1])
        return json.dumps([{'Id': 'id'+str(index), 'Created': f'2020-01-{10-index:02}T00:00:00Z'}])
    preview = m.image_plan(tmp_path, runner, now=86400*20000)
    assert len(preview['imageReviewCandidates']) == 2
    assert not any(call[:3] == ['docker', 'image', 'rm'] for call in calls)
    assert m.image_plan(tmp_path, runner, now=86400*20000, apply=True)['imagesRemoved'] == 2
    assert all(call[-1].startswith('xhblogs-api:candidate-') for call in calls if call[:3] == ['docker', 'image', 'rm'])


def test_frontend_artifact_retention_dry_run_and_apply(tmp_path):
    directory = tmp_path / 'deploy/frontend-output'
    directory.mkdir(parents=True)
    for i in range(6):
        path = directory / ('prebuilt-web-2026010' + str(i))
        path.mkdir()
        (path / 'artifact.json').write_text('{}')
        os.utime(path, (i, i))
    protected = {'prebuilt-web-20260100.tar.gz'}
    result = m.artifact_cleanup(tmp_path, protected, False, 86400*60, 30, 3)
    assert len(result['expiredFrontendOutputs']) == 2
    assert len(list(directory.iterdir())) == 6
    m.artifact_cleanup(tmp_path, protected, True, 86400*60, 30, 3)
    assert len(list(directory.iterdir())) == 4
    assert (directory / 'prebuilt-web-20260100').is_dir()
