"""Audit and stage legacy public uploads; explicitly activate a checked manifest.
Original files and URLs remain addressable. New normalized variants are copied
before public text references change, with snapshot checks and rollback backups.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import os
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'my-blog-manager'))
from cms_core.storage import lock, atomic_write
from cms_core.images import save_upload
from PIL import Image

LEGACY = re.compile(r'(?<![\w/.:=-])(?:(?:https?://[^\s\x22\x27<>\)\]]+?))?/uploads/(?:(?:articles|about|chapters)/[\w-]{1,120}/)?(?P<name>[a-f0-9]{32}\.(?:jpg|jpeg|png|webp))(?=$|[\s\x22\x27<>\)\]?#])')
PUBLIC_JSON = {'site.json', 'albums.json', 'friends.json', 'projects.json', 'series.json'}
PUBLIC_DIRS = {'posts', 'chapters', 'chatters', 'moments'}
HOSTS = {'xuhu.online', 'www.xuhu.online'}


def matches(text):
    return [match for match in LEGACY.finditer(text) if not urlsplit(match.group()).netloc or urlsplit(match.group()).netloc in HOSTS]


def public_paths(content):
    paths = [content / name for name in PUBLIC_JSON | {'about.md'} if (content / name).is_file()]
    for name in PUBLIC_DIRS:
        directory = checked(content, content / name)
        if directory.exists():
            paths.extend(directory.rglob('*.md'))
    return sorted(paths)


def checked(root, path):
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError('Path escapes root')
    for item in (path, *path.parents):
        if item.is_symlink():
            raise ValueError('Symlink refused')
    return path


def audit(content, stage=None):
    content = Path(content).absolute()
    checked(content, content)
    if stage is not None:
        stage = Path(stage).absolute()
        if stage.resolve().is_relative_to(content.resolve()) or content.resolve().is_relative_to(stage.resolve()):
            raise ValueError('Stage must be separate from live content')
        checked(stage, stage)
        if stage.exists():
            raise ValueError('Use a new staging directory')
    with lock(content):
        paths = public_paths(content)
        snapshots = {}
        references = {}
        for path in sorted(paths):
            checked(content, path)
            data = path.read_bytes()
            relative = path.relative_to(content).as_posix()
            snapshots[relative] = hashlib.sha256(data).hexdigest()
            for name in {match.group("name") for match in matches(data.decode("utf8"))}:
                references.setdefault(name, []).append(relative)
        items = []
        for name, owners in sorted(references.items()):
            path = checked(content, content / 'uploads' / name)
            item = {'source': '/uploads/' + name, 'references': owners}
            try:
                if path.stat().st_size > 8_000_000:
                    raise ValueError('Image exceeds 8 MB')
                data = path.read_bytes()
                with Image.open(path) as image:
                    if image.format not in {'JPEG', 'PNG', 'WEBP'} or getattr(image, 'is_animated', False) or image.width * image.height > 16_000_000:
                        raise ValueError('Animated, unsupported or over 16 MP')
                item['sha256'] = hashlib.sha256(data).hexdigest()
                item['bytes'] = len(data)
                if stage is not None:
                    item['stagedUrl'] = '/uploads/' + save_upload(stage, data)
                    prefix = item['stagedUrl'].split('/')[-1].removesuffix('.webp')
                    item['stagedHashes'] = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in (stage / 'uploads').glob(prefix + '*.webp')}
                item['status'] = 'staged' if stage is not None else 'eligible'
            except (ValueError, OSError, SyntaxError, Image.DecompressionBombError) as error:
                item['status'] = 'skipped'
                item['reason'] = str(error)
            items.append(item)
        result = {'version': 1, 'mode': 'stage-only' if stage is not None else 'audit', 'textSnapshots': snapshots, 'images': items,
                  'liveReferencesChanged': False, 'originalsDeleted': False}
        if stage is not None:
            stage.mkdir(exist_ok=True, parents=True)
            (stage / 'migration-manifest.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
        return result


def activate(content, stage, writer=atomic_write):
    """Activate a staged manifest after a complete locked snapshot comparison.

    Originals remain addressable, including references in private/recycle data.
    New normalized files form independent inventory groups.
    """
    content = Path(content).absolute()
    stage = Path(stage).absolute()
    checked(content, content)
    checked(stage, stage)
    if stage.resolve().is_relative_to(content.resolve()) or content.resolve().is_relative_to(stage.resolve()):
        raise ValueError('Stage must be separate from live content')
    manifest_path = checked(stage, stage / 'migration-manifest.json')
    manifest = json.loads(manifest_path.read_text(encoding='utf8'))
    receipt = checked(stage, stage / 'activation.json')
    if receipt.exists():
        return json.loads(receipt.read_text(encoding='utf8'))
    with lock(content):
        originals = {}
        for path in public_paths(content):
            checked(content, path)
            originals[path.relative_to(content).as_posix()] = path.read_bytes()
        hashes = {name: hashlib.sha256(data).hexdigest() for name, data in originals.items()}
        if hashes != manifest['textSnapshots']:
            raise ValueError('Public content changed since staging; create a fresh stage')
        mapping = {}
        files = {}
        for item in manifest['images']:
            if item['status'] != 'staged':
                continue
            old = item['source'].removeprefix('/uploads/')
            new = item['stagedUrl'].removeprefix('/uploads/')
            if not re.fullmatch(r'[a-f0-9]{32}\.(?:jpg|jpeg|png|webp)', old) or not re.fullmatch(r'[a-f0-9]{32}-r[0-9]+\.webp', new):
                raise ValueError('Invalid manifest image mapping')
            source = checked(content, content / 'uploads' / old)
            if hashlib.sha256(source.read_bytes()).hexdigest() != item['sha256']:
                raise ValueError('Source image changed since staging')
            mapping[old] = new
            # Only upload-normalizer filenames belonging to this new identifier.
            group = new.removesuffix('.webp')
            for name in [new, group + '-640.webp', group + '-960.webp']:
                path = checked(stage, stage / 'uploads' / name)
                if path.is_file():
                    files[name] = path.read_bytes()
                    if hashlib.sha256(files[name]).hexdigest() != item['stagedHashes'].get(name):
                        raise ValueError('Staged image changed since staging')
            if new not in files:
                raise ValueError('Missing staged image')
        changed = {}
        for name, data in originals.items():
            text = data.decode('utf8')
            def replace(match):
                old = match.group('name')
                return match.group()[:-len(old)] + mapping[old] if old in mapping else match.group()
            # The host check applies to the complete URL, never a substring.
            allowed = {match.span() for match in matches(text)}
            updated = LEGACY.sub(lambda match: replace(match) if match.span() in allowed else match.group(), text)
            if updated != text:
                changed[name] = updated
        backup = checked(stage, stage / 'text-backups')
        backup.mkdir(exist_ok=False)
        for name in changed:
            target = checked(stage, backup / name)
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open('xb') as handle:
                handle.write(originals[name]); handle.flush(); os.fsync(handle.fileno())
        # Publish image copies before references; existing files must match exactly.
        for name, data in files.items():
            target = checked(content, content / 'uploads' / name)
            if target.exists():
                if target.read_bytes() != data:
                    raise ValueError('Conflicting normalized image')
            else:
                with target.open('xb') as handle:
                    handle.write(data); handle.flush(); os.fsync(handle.fileno())
        written = []
        try:
            for name, text in changed.items():
                written.append(name)
                writer(checked(content, content / name), text)
            result = {'applied': True, 'changedTextFiles': sorted(changed), 'images': len(mapping), 'originalsDeleted': False}
            atomic_write(receipt, json.dumps(result))
            return result
        except BaseException:
            for name in reversed(written):
                atomic_write(content / name, originals[name].decode('utf8'))
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--content', required=True)
    parser.add_argument('--stage', help='A new staging directory outside live content; existing stage when applying')
    parser.add_argument('--apply', action='store_true', help='Explicitly activate the previously staged manifest')
    args = parser.parse_args()
    if args.apply and not args.stage:
        parser.error('--apply requires --stage')
    result = activate(args.content, args.stage) if args.apply else audit(args.content, args.stage)
    print(json.dumps(result, ensure_ascii=False))
