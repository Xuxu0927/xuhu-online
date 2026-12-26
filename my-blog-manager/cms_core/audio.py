"""Recognize supported audio by container signature and parsed audio metadata."""
import io
import math
import wave
import warnings
from mutagen import MutagenError
from mutagen.id3 import ID3
from PIL import Image,ImageOps,UnidentifiedImageError
from mutagen.mp3 import MP3
from mutagen.mp4 import MP4
from mutagen.oggvorbis import OggVorbis
from mutagen.oggopus import OggOpus
from mutagen.flac import FLAC
from .images import UPLOAD_DECODE_LOCK

MAX_AUDIO_BYTES = 30 * 1024 * 1024
MAX_REQUEST_BYTES = 32 * 1024 * 1024
MAX_COVER_BYTES = 8_000_000
MAX_COVER_PIXELS = 16_000_000

def embedded_cover(data: bytes,extension: str) -> bytes | None:
    with UPLOAD_DECODE_LOCK:
        return _embedded_cover(data,extension)

def _embedded_cover(data: bytes,extension: str) -> bytes | None:
    """Extract an MP3 APIC picture; invalid artwork never blocks valid audio."""
    if extension != '.mp3': return None
    try: pictures=ID3(io.BytesIO(data)).getall('APIC')
    except (MutagenError,ValueError,OSError): return None
    for picture in sorted(pictures,key=lambda item:item.type!=3):
        raw=picture.data
        if not isinstance(raw,bytes) or not raw or len(raw)>MAX_COVER_BYTES: continue
        try:
            with warnings.catch_warnings():
                warnings.simplefilter('error',Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(raw)) as probe:
                    if probe.format not in ('JPEG','PNG','WEBP','GIF') or probe.width*probe.height>MAX_COVER_PIXELS: continue
                    probe.verify()
                with Image.open(io.BytesIO(raw)) as image:
                    image.seek(0);image.thumbnail((1024,1024))
                    cover=ImageOps.exif_transpose(image).convert('RGBA' if 'A' in image.getbands() or 'transparency' in image.info else 'RGB')
                    output=io.BytesIO();cover.save(output,format='WEBP',quality=85,method=4)
                    return output.getvalue()
        except (UnidentifiedImageError,ValueError,OSError,SyntaxError,Image.DecompressionBombError,Image.DecompressionBombWarning): continue
    return None

def has_mp4_media_data(data: bytes) -> bool:
    offset=0
    found=False
    while offset+8<=len(data):
        size=int.from_bytes(data[offset:offset+4],'big'); header=8
        if size==1:
            if offset+16>len(data): return False
            size=int.from_bytes(data[offset+8:offset+16],'big'); header=16
        elif size==0: size=len(data)-offset
        if size<header or offset+size>len(data): return False
        if data[offset+4:offset+8]==b'mdat' and size>header: found=True
        offset+=size
    return found and offset==len(data)


def audio_extension(data: bytes) -> str:
    """Ignore user-supplied MIME/filename; reject headers without audio streams."""
    source = io.BytesIO(data)
    try:
        if data[:4] == b'RIFF' and data[8:12] == b'WAVE':
            with wave.open(source) as audio:
                frames = audio.getnframes()
                if not frames or audio.getframerate() <= 0 or audio.getnchannels() <= 0:
                    raise ValueError('Empty WAV')
                expected = frames * audio.getnchannels() * audio.getsampwidth()
                if len(audio.readframes(frames)) != expected:
                    raise ValueError('Truncated WAV')
            return '.wav'
        if data[:4] == b'fLaC':
            audio, extension = FLAC(source), '.flac'
            offset=4
            while offset+4<=len(data):
                last=bool(data[offset]&0x80)
                offset+=4+int.from_bytes(data[offset+1:offset+4],'big')
                if last: break
            if len(data)-offset<8 or data[offset]!=0xff or data[offset+1]&0xfe!=0xf8:
                raise ValueError('Missing FLAC audio frames')
        elif data[:4] == b'OggS':
            audio = OggOpus(source) if b'OpusHead' in data[:512] else OggVorbis(source)
            extension = '.ogg'
        elif data[4:8] == b'ftyp':
            if not has_mp4_media_data(data): raise ValueError('Missing MP4 audio samples')
            audio, extension = MP4(source), '.m4a'
            # A video-only MP4 container must never be admitted as audio.
            if not (audio.info.codec=='alac' or audio.info.codec.startswith('mp4a')):
                raise ValueError('Unsupported MP4 audio codec')
        elif data[:3] == b'ID3' or (len(data) >= 2 and data[0] == 0xff and data[1] & 0xe0 == 0xe0):
            audio, extension = MP3(source), '.mp3'
        else:
            raise ValueError('Unsupported audio signature')
        if not math.isfinite(audio.info.length) or audio.info.length <= 0:
            raise ValueError('Empty audio stream')
        return extension
    except Exception as error:
        raise ValueError('Invalid or unsupported audio') from error
