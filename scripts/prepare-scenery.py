"""Prepare a scenery directory without changing originals.

python scripts/prepare-scenery.py --source C:/path/to/photos
python scripts/register-prepared-scenery.py
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from PIL import Image, ImageOps

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=Path(__file__).resolve().parent.parent/'.backups/scenery-prepared')
    args=parser.parse_args();source=args.source.resolve();target=args.output.resolve()
    if not source.is_dir():parser.error('Source must be an existing directory')
    if target==source or target.is_relative_to(source):parser.error('Output must be outside the original photo directory')
    target.mkdir(parents=True,exist_ok=True)
    if (target/'manifest.json').exists():parser.error('Existing output manifest; choose a new --output to preserve earlier records')
    records=[];seen={};failures=[]
    def order(path):
        numbers=re.findall(r'\d+',path.stem)
        return (int(numbers[-1]) if numbers else 999999,str(path))
    for path in sorted(source.rglob('*'),key=order):
        if not path.is_file() or path.suffix.lower() not in {'.jpg','.jpeg','.png','.webp'}:continue
        digest=hashlib.sha256(path.read_bytes()).hexdigest()
        if digest in seen:seen[digest]['originals'].append(str(path));continue
        try:
            with Image.open(path) as opened:opened.verify()
            with Image.open(path) as opened:
                photo=ImageOps.exif_transpose(opened);original_size=list(photo.size)
                photo.thumbnail((1920,1920),Image.Resampling.LANCZOS);photo=photo.convert('RGB')
                name=f'scenery-{len(records)+1:03d}-{digest[:8]}';files=[]
                for width,quality,suffix in [(1920,82,''),(960,78,'-960'),(640,75,'-640')]:
                    preview=photo.copy();preview.thumbnail((width,width),Image.Resampling.LANCZOS)
                    filename=f'{name}{suffix}.webp';preview.save(target/filename,'WEBP',quality=quality,method=4)
                    files.append({'name':filename,'width':preview.width,'height':preview.height,'bytes':(target/filename).stat().st_size})
                record={'id':name,'sha256':digest,'originals':[str(path)],'originalSize':original_size,'files':files}
                seen[digest]=record;records.append(record)
        except (OSError,ValueError,SyntaxError,Image.DecompressionBombError) as error:failures.append({'source':str(path),'error':str(error)})
    (target/'manifest.json').write_text(json.dumps({'photos':records,'failures':failures},ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps({'photos':len(records),'failures':len(failures),'output':str(target)},ensure_ascii=False))

if __name__=='__main__':main()
