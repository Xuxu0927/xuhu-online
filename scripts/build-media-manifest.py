"""Build readonly bundled-image metadata for the CMS; contains no disk paths."""
from pathlib import Path
import json
import re
from PIL import Image

root=Path(__file__).resolve().parent.parent
public=root/'XHBlogs/public'
image_root=public/'images'
captions={item['url']:item.get('caption','') for item in json.loads((root/'XHBlogs/data/backgrounds.json').read_text(encoding='utf8'))}
records=[]
for path in sorted(image_root.rglob('*')):
    if not path.is_file() or path.is_symlink() or path.suffix.lower() not in {'.webp','.jpg','.jpeg','.png','.gif'}:continue
    if re.search(r'-(640|960)$',path.stem):continue
    url='/'+path.relative_to(public).as_posix()
    variants=[path.with_name(path.stem+suffix+path.suffix) for suffix in ['-640','-960']]
    files=[path,*[variant for variant in variants if variant.is_file()]]
    with Image.open(path) as image:width,height=image.size
    thumbnail='/'+files[1].relative_to(public).as_posix() if len(files)>1 else url
    records.append({'url':url,'thumbnail':thumbnail,'name':captions.get(url) or path.name,'width':width,'height':height,'size':sum(file.stat().st_size for file in files),'files':['/'+file.relative_to(public).as_posix() for file in files]})
output=root/'XHBlogs/data/media-builtins.json'
output.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
(root/'XHBlogs/data/image-dimensions.json').write_text(json.dumps({item['url']:[item['width'],item['height']] for item in records},separators=(',',':')),encoding='utf8')
print(json.dumps({'images':len(records),'output':str(output)},ensure_ascii=False))
