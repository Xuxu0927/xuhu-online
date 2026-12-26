"""Conservative host maintenance. Linux only; all mutations require --apply."""
import argparse
from contextlib import contextmanager, ExitStack
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import shutil
import tarfile
import time

ARCHIVE = re.compile(r'(?:daily-\d{8}T\d{6}Z|site-\d{8}-\d{6}|pre-candidate-[a-f0-9]{12}|source-\d[\w.-]*|prebuilt-web-\d[\w.-]*)(?:\.source-backup)?\.tar\.gz\Z')
WEEKLY = re.compile(r'weekly-\d{4}-W\d{2}\.tar\.gz\Z')


def backup_week(timestamp):
    local = timestamp.astimezone(dt.timezone(dt.timedelta(hours=8)))
    year, week, _ = local.isocalendar()
    return f'weekly-{year:04d}-W{week:02d}.tar.gz'


def snapshot_retention(directory, daily, now, apply):
    this_week = backup_week(dt.datetime.fromtimestamp(now, dt.timezone.utc))
    week_sources = {}
    for path in daily:
        timestamp = dt.datetime.strptime(path.name, 'daily-%Y%m%dT%H%M%SZ.tar.gz').replace(tzinfo=dt.timezone.utc)
        week = backup_week(timestamp)
        checksum = path.with_suffix('.gz.sha256')
        if week < this_week and checksum.is_file() and not checksum.is_symlink():
            week_sources.setdefault(week, path)
    existing = {path.name for path in directory.iterdir()
                if WEEKLY.fullmatch(path.name) and path.is_file() and not path.is_symlink()}
    keep_weekly = sorted(existing | week_sources.keys(), reverse=True)[:4]
    for name in existing.intersection(keep_weekly):
        checksum = (directory / name).with_suffix('.gz.sha256')
        if not checksum.is_file() or checksum.is_symlink():
            raise ValueError(f'Missing weekly backup checksum: {name}')
    promotions = {name: week_sources[name] for name in keep_weekly if name not in existing}
    if apply:
        for name, source in promotions.items():
            expected = source.with_suffix('.gz.sha256').read_text().split()
            with source.open('rb') as stream:
                digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            if not expected or digest != expected[0]:
                raise ValueError(f'Weekly backup source checksum failed: {source.name}')
            target = directory / name
            checksum = target.with_suffix('.gz.sha256')
            os.link(source, target)
            try:
                with os.fdopen(os.open(checksum, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as stream:
                    stream.write(f'{digest}  {name}\n')
            except Exception:
                target.unlink()
                raise
    expired = [path.name for path in daily[14:]] + sorted(existing - set(keep_weekly))
    return expired, {'keptDaily': [path.name for path in daily[:14]], 'keptWeekly': keep_weekly,
                     'weeklyPromotions': {name: path.name for name, path in promotions.items()}}


def run(args):
    return subprocess.check_output(args, text=True, timeout=90).strip()


def safe(root, relative):
    path = root / relative
    # Reject symlinks at every level, including a redirected backups directory.
    for component in [path, *path.parents]:
        if component == root.parent:
            break
        if component.is_symlink():
            raise ValueError('Symlink target refused: ' + str(path))
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError('Target escapes application root')
    return path


def cleanup(root, apply=False, now=None, days=30, keep=7, protected_releases=None):
    now = time.time() if now is None else now
    directory = safe(root, 'backups')
    candidates = sorted((p for p in directory.iterdir() if p.is_file() and not p.is_symlink()
                         and ARCHIVE.fullmatch(p.name)), key=lambda p: p.stat().st_mtime, reverse=True)
    protected = set()
    for status in directory.glob('source-*.status.json'):
        if status.is_symlink():
            continue
        try:
            data = json.loads(status.read_text())
            release = data.get('release', '')
            if data.get('success') and (protected_releases is None or release in protected_releases):
                protected.add(Path(data['sourceBackup']).name)
                stamp = status.name.removeprefix('source-').removesuffix('.tar.status.json')
                protected.add('prebuilt-web-' + stamp + '.tar.gz')
                if release in (protected_releases or ()):
                    protected.add('source-' + stamp + '.tar.gz')
                    protected.add('pre-' + release + '.tar.gz')
        except (OSError, ValueError, KeyError):
            continue
    def category(path):
        if path.name.startswith('daily-'):
            return 'daily'
        if '.source-backup.' in path.name:
            return 'source-backup'
        return path.name.split('-', 1)[0]
    daily = sorted((path for path in candidates if re.fullmatch(r'daily-\d{8}T\d{6}Z\.tar\.gz', path.name)), reverse=True)
    removed, snapshots = snapshot_retention(directory, daily, now, apply)
    counts = {}
    for path in candidates:
        kind = category(path)
        if kind == 'daily' or path.name in protected:
            continue
        counts[kind] = counts.get(kind, 0) + 1
        if counts[kind] > keep and now - path.stat().st_mtime > days * 86400:
            removed.append(path.name)
    if apply:
        for name in removed:
            path = safe(root, Path('backups') / name)
            path.unlink()
            checksum = path.with_suffix('.gz.sha256')
            if checksum.is_file() and not checksum.is_symlink():
                checksum.unlink()
    return {'apply': apply, 'expiredArchives': removed, **snapshots,
            **artifact_cleanup(root, protected, apply, now, days, keep)}


def artifact_cleanup(root, protected, apply, now, days, keep):
    directory = safe(root, 'deploy/frontend-output')
    removed = []
    if directory.exists():
        candidates = sorted((p for p in directory.iterdir() if re.fullmatch(r'prebuilt-web-\d[\w.-]*', p.name) and p.is_dir() and not p.is_symlink()), key=lambda p: p.stat().st_mtime, reverse=True)
        for path in candidates[max(3, keep):]:
            if path.name + '.tar.gz' in protected or now - path.stat().st_mtime <= days * 86400:
                continue
            safe(root, path.relative_to(root))
            # Refuse the whole artifact if any nested entry redirects elsewhere.
            if any(item.is_symlink() for item in path.rglob('*')):
                continue
            removed.append(path.relative_to(root).as_posix())
            if apply:
                shutil.rmtree(path)
    return {'expiredFrontendOutputs': removed}


def image_plan(root, runner=run, now=None, apply=False):
    """Remove only old explicit candidate tags; never prune shared Docker state."""
    now = time.time() if now is None else now
    state = json.loads(safe(root, 'deploy/.release-state.json').read_text())
    protected = set()
    for group in ('stable', 'previous'):
        for value in state.get(group, {}).values():
            info = json.loads(runner(['docker', 'image', 'inspect', value]))[0]
            protected.add(info['Id'])
    for repository in ('xhblogs-api', 'xhblogs-web'):
        for tag in ('current', 'previous'):
            try:
                protected.add(json.loads(runner(['docker', 'image', 'inspect', repository + ':' + tag]))[0]['Id'])
            except subprocess.CalledProcessError:
                pass
    containers = runner(['docker', 'ps', '-aq']).splitlines()
    if containers:
        protected.update(json.loads(runner(['docker', 'inspect', '--format', '{{json .Image}}', identifier])) for identifier in containers)
    rows = []
    for line in runner(['docker', 'image', 'ls', '--no-trunc', '--format', '{{json .}}']).splitlines():
        row = json.loads(line)
        if row['Repository'] not in {'xhblogs-api', 'xhblogs-web'} or not re.fullmatch(r'candidate-[a-f0-9]{12}', row['Tag']):
            continue
        info = json.loads(runner(['docker', 'image', 'inspect', row['ID']]))[0]
        created = dt.datetime.fromisoformat(re.sub(r'\.\d+', '', info['Created']).replace('Z', '+00:00')).timestamp()
        rows.append((created, row['Repository'], row['Tag'], info['Id']))
    candidates = []
    for repository in ['xhblogs-api', 'xhblogs-web']:
        ordered = sorted((row for row in rows if row[1] == repository), reverse=True)
        for created, repo, tag, identifier in ordered[3:]:
            if now - created > 7 * 86400 and identifier not in protected:
                candidates.append(repo + ':' + tag)
    removed = []
    if apply:
        for tag in candidates:
            # Recheck container references immediately before each removal.
            identifier = json.loads(runner(['docker', 'image', 'inspect', tag]))[0]['Id']
            used = runner(['docker', 'ps', '-aq']).splitlines()
            if identifier in protected or any(json.loads(runner(['docker', 'inspect', '--format', '{{json .Image}}', item])) == identifier for item in used):
                continue
            runner(['docker', 'image', 'rm', tag])
            removed.append(tag)
    return {'imageReviewCandidates': candidates, 'imagesRemoved': len(removed), 'removedImageTags': removed}


def protected_source_releases(root, runner=run):
    state = json.loads(safe(root, 'deploy/.release-state.json').read_text())
    try:
        web_images = {state[group]['web'] for group in ('stable', 'previous')}
    except KeyError:
        return None
    tags = {image: set() for image in web_images}
    for line in runner(['docker', 'image', 'ls', '--no-trunc', '--format', '{{json .}}', 'xhblogs-web']).splitlines():
        row = json.loads(line)
        if row['ID'] in tags and re.fullmatch(r'candidate-[a-f0-9]{12}', row['Tag']):
            tags[row['ID']].add(row['Tag'])
    # Older releases may lack a candidate tag. Preserve verified archives if the mapping is incomplete.
    if not all(tags.values()):
        return None
    return set().union(*tags.values())


@contextmanager
def runtime_write_locks(root):
    """Match filelock's Unix flock without changing existing lock ownership/mode."""
    import fcntl
    with ExitStack() as stack:
        for relative in ['runtime/content', 'runtime/secrets']:
            directory = safe(root, relative)
            lock = safe(root, relative + '/.write.lock')
            try:
                descriptor = os.open(lock, os.O_RDWR | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
                parent = directory.stat()
                os.fchown(descriptor, parent.st_uid, parent.st_gid)
            except FileExistsError:
                descriptor = os.open(lock, os.O_RDWR | os.O_NOFOLLOW)
            handle = stack.enter_context(os.fdopen(descriptor, 'r+b'))
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def backup(root, lock_context=runtime_write_locks):
    directory = safe(root, 'backups')
    directory.mkdir(exist_ok=True, mode=0o700)
    directory.chmod(0o700)
    inputs = ['runtime/content', 'runtime/secrets']
    for name in inputs:
        if not safe(root, name).is_dir():
            raise ValueError('Missing required backup source: ' + name)
    inputs += [name for name in ['deploy/.env', '.env', 'deploy/.release-state.json', 'deploy/.api-source.json']
               if safe(root, name).exists()]
    # Do not follow content symlinks or archive special files.
    def checked(info):
        if Path(info.name).name == '.write.lock':
            return None
        if not (info.isfile() or info.isdir()):
            raise ValueError('Unsupported backup entry: ' + info.name)
        return info
    stamp = dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    target = directory / ('daily-' + stamp + '.tar.gz')
    temporary = directory / (target.name + '.partial')
    try:
        with temporary.open('xb') as output:
            temporary.chmod(0o600)
            with lock_context(root):
                with tarfile.open(fileobj=output, mode='w:gz', dereference=False, compresslevel=1) as archive:
                    for name in inputs:
                        archive.add(safe(root, name), arcname=name, filter=checked)
            output.flush()
            os.fsync(output.fileno())
        with tarfile.open(temporary, 'r:gz') as archive:
            names = {item.name for item in archive.getmembers()}
            if not set(inputs).issubset(names):
                raise ValueError('Backup validation failed')
            for item in archive.getmembers():
                if item.isfile():
                    with archive.extractfile(item) as source:
                        while source.read(1024 * 1024):
                            pass
        if target.exists():
            raise FileExistsError(target)
        temporary.rename(target)
        with target.open('rb') as source:
            digest = hashlib.file_digest(source, 'sha256').hexdigest()
        checksum = target.with_suffix('.gz.sha256')
        checksum.write_text(digest + '  ' + target.name + '\n')
        checksum.chmod(0o600)
        return target
    finally:
        temporary.unlink(missing_ok=True)


def offsite(archive, destination, identity, known_hosts, runner=run):
    # Legacy scp remote paths may be interpreted by a shell; permit a narrow syntax.
    if not re.fullmatch(r'[A-Za-z0-9_.-]+@[A-Za-z0-9_.-]+:/[A-Za-z0-9_./-]+', destination or ''):
        raise ValueError('Offsite destination required: user@host:/absolute/directory')
    if not identity or not known_hosts:
        raise ValueError('Offsite SSH identity and known-hosts file required')
    return runner(['scp', '-B', '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + known_hosts,
                   '-i', identity, str(archive), str(archive.with_suffix('.gz.sha256')), destination.rstrip('/') + '/'])


def recover(root, apply=False, runner=run, now=None):
    now = time.time() if now is None else now
    state_file = safe(root, 'backups/maintenance-recovery.json')
    state = json.loads(state_file.read_text()) if state_file.exists() else {}
    compose = ['docker', 'compose', '--project-directory', str(root / 'deploy'), '-f', str(root / 'deploy/compose.yaml')]
    actions = []
    for service in ['api', 'web']:
        ids = runner(compose + ['ps', '-a', '-q', service]).splitlines()
        if len(ids) != 1:
            state[service] = {**state.get(service, {}), 'failures': 0}
            continue
        status = json.loads(runner(['docker', 'inspect', '--format', '{{json .State}}', ids[0]]))
        unhealthy = status.get('Health', {}).get('Status') == 'unhealthy'
        previous = state.get(service, {})
        failures = previous.get('failures', 0) + 1 if unhealthy else 0
        attempts = [stamp for stamp in previous.get('attempts', []) if now - stamp < 86400]
        if failures >= 3 and len(attempts) < 2 and (not attempts or now - attempts[-1] >= 900):
            actions.append(service)
            if apply:
                runner(compose + ['restart', '--no-deps', service])
                attempts.append(now)
                failures = 0
        state[service] = {'failures': failures, 'attempts': attempts}
    if apply:
        temporary = safe(root, 'backups/maintenance-recovery.tmp')
        temporary.write_text(json.dumps(state))
        temporary.chmod(0o600)
        temporary.replace(state_file)
    return {'apply': apply, 'restart': actions}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['cleanup', 'backup', 'recover', 'image-plan'])
    parser.add_argument('--root', default='/opt/xhblogs')
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--journals', action='store_true', help='Rotate and trim system journals after backup cleanup')
    args = parser.parse_args()
    if args.journals and (args.action != 'cleanup' or not args.apply):
        parser.error('--journals requires cleanup --apply')
    root = Path(args.root).absolute()
    if root.is_symlink() or root.resolve() == Path('/') or not (root / 'deploy/compose.yaml').is_file():
        raise ValueError('Expected an explicit application root with deploy/compose.yaml')
    backups = safe(root, 'backups')
    if not backups.exists():
        if not args.apply:
            print(json.dumps({'apply': False, 'skipped': 'backups directory does not exist'}))
            return
        backups.mkdir(mode=0o700)
    import fcntl
    with safe(root, 'backups/deployment.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print(json.dumps({'skipped': 'deployment or maintenance active'}))
            return
        processes = run(['ps', '-eo', 'args']).splitlines()
        if any(line.startswith(('docker build ', 'docker buildx build ', 'python3 -u /opt/xhblogs/backups/resource-limited-deploy.py', 'python3 -u /opt/xhblogs/backups/frontend-only-deploy.py')) for line in processes):
            print(json.dumps({'skipped': 'build active'}))
            return
        if args.action == 'image-plan':
            print(json.dumps(image_plan(root)))
        elif args.action == 'cleanup':
            protected = protected_source_releases(root)
            print(json.dumps({**cleanup(root, args.apply, protected_releases=protected),
                              **image_plan(root, apply=args.apply)}), flush=True)
            if args.journals:
                print(run(['journalctl', '--rotate', '--vacuum-size=512M', '--vacuum-time=30d']))
        elif args.action == 'recover':
            print(json.dumps(recover(root, args.apply)))
        elif not args.apply:
            print(json.dumps({'apply': False, 'backup': 'content, secrets, env and release manifests', 'offsiteConfigured': bool(os.environ.get('XHBLOGS_OFFSITE_DESTINATION'))}))
        else:
            archive = backup(root)
            print(json.dumps({'backup': str(archive), 'validated': True}), flush=True)
            destination = os.environ.get('XHBLOGS_OFFSITE_DESTINATION')
            if destination:
                offsite(archive, destination, os.environ.get('XHBLOGS_OFFSITE_IDENTITY'), os.environ.get('XHBLOGS_OFFSITE_KNOWN_HOSTS'))
                print(json.dumps({'offsiteTransferred': True}))
            else:
                print(json.dumps({'offsiteTransferred': False, 'reason': 'destination not configured'}))


if __name__ == '__main__':
    main()
