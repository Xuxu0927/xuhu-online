"""Make a common-character cut from the original licensed variable font."""
from pathlib import Path
import argparse, hashlib, io
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1] / 'XHBlogs'
parser = argparse.ArgumentParser()
parser.add_argument('font', type=Path)
parser.add_argument('--extra', type=Path, help='Optional UTF-8 sample of published text')
parser.add_argument('--reading', type=Path, help='Extra characters from published articles, kept out of the UI download')
parser.add_argument('--reuse-ui', type=Path, help='Keep an existing common UI font and its cache key')
args = parser.parse_args()
directory = root/'public/fonts/source-han-sans'
css = root/'app/source-han-sans.css'
lines = []
used = set()

def add_subset(sample):
    font = TTFont(args.font, recalcTimestamp=False)
    points = set(map(ord, sample)).intersection(font.getBestCmap()) - used - set(range(128))
    if not points:
        return
    options = subset.Options()
    options.name_IDs += [13, 14]
    cut = subset.Subsetter(options)
    cut.populate(unicodes=points)
    cut.subset(font)
    for rec in font['name'].names:
        if rec.nameID in (1, 4, 16):
            rec.string = 'XH Reading Sans'.encode(rec.getEncoding())
        elif rec.nameID in (3, 6, 25):
            rec.string = 'XHReadingSans-VF'.encode(rec.getEncoding())
    buf = io.BytesIO()
    font.flavor = 'woff2'
    font.save(buf)
    data = buf.getvalue()
    name = 'common-' + hashlib.sha256(data).hexdigest()[:12] + '.woff2'
    (directory/name).write_bytes(data)
    lines.append(face(name, points))
    used.update(points)
    print(name, len(points), 'glyphs', len(data), 'bytes')

def ranges(codes):
    groups=[]
    for c in sorted(codes):
        if groups and groups[-1][1]+1==c:groups[-1][1]=c
        else:groups.append([c,c])
    return ','.join(f'U+{a:X}-{b:X}' if a!=b else f'U+{a:X}' for a,b in groups)
def face(file,codes):
    return '@font-face { font-family: "XH Reading Sans"; font-style: normal; font-weight: 250 900; font-display: swap; src: url("/fonts/source-han-sans/'+file+'") format("woff2"); unicode-range: '+ranges(codes)+'; }'
if args.reuse_ui:
    if args.reuse_ui.resolve().parent != directory.resolve():
        parser.error('Use an existing UI font in public/fonts/source-han-sans')
    points = set(TTFont(args.reuse_ui).getBestCmap()) - used
    lines.append(face(args.reuse_ui.name, points))
    used.update(points)
else:
    sample = args.extra.read_text(encoding='utf8') if args.extra else ''
    for pattern in ['app/**/*.tsx', 'components/**/*.tsx', 'data/default-site.json', 'lib/dates.ts']:
        for file in root.glob(pattern):
            sample += file.read_text(encoding='utf8')
    add_subset(sample)
if args.reading:
    add_subset(args.reading.read_text(encoding='utf8'))
for shard in sorted(directory.glob('cn-*.woff2')):
    rest = set(TTFont(shard).getBestCmap()).difference(used)
    if rest:
        lines.append(face(shard.name, rest))
css.write_bytes(('\n'.join(lines) + '\n').encode())
