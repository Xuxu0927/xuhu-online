import io
import wave
import pytest
from fastapi.testclient import TestClient
from cms_core.server import create_app
from cms_core.auth import initialize_admin
from cms_core.audio import MAX_AUDIO_BYTES, MAX_REQUEST_BYTES, audio_extension
from mutagen.id3 import ID3,APIC
from PIL import Image

ORIGIN={'Origin':'http://testserver'}

def wav_bytes():
    output=io.BytesIO()
    with wave.open(output,'wb') as audio:
        audio.setnchannels(1); audio.setsampwidth(2); audio.setframerate(8000)
        audio.writeframes(b'\0\0'*8000)
    return output.getvalue()

def mp3_bytes(pictures=()):
    # MPEG-1 Layer III frames with zero side-info/sample data (silence).
    output=io.BytesIO((b'\xff\xfb\x90\x64'+b'\0'*413)*40)
    tags=ID3()
    for index,(kind,data) in enumerate(pictures):tags.add(APIC(mime='image/jpeg',type=kind,desc=str(index),data=data))
    tags.save(output)
    return output.getvalue()

def picture_bytes(color,size=(20,20)):
    output=io.BytesIO();Image.new('RGB',size,color).save(output,format='PNG');return output.getvalue()

def test_mp3_cover_is_extracted_and_front_cover_preferred(audio_client):
    login(audio_client)
    data=mp3_bytes([(4,picture_bytes('blue')),(3,picture_bytes('red',(1800,1600)))])
    response=audio_client.post('/api/uploads/audio',files={'file':('song.mp3',data,'audio/mpeg')},headers=ORIGIN)
    assert response.status_code==200
    result=response.json();assert result['url'].endswith('.mp3') and result['cover'].endswith('.webp')
    saved=audio_client.app.state.content/'uploads'/result['cover'].split('/')[-1]
    with Image.open(saved) as image:
        assert max(image.size)<=1024
        red,green,blue=image.convert('RGB').getpixel((0,0));assert red>220 and green<30 and blue<30
    assert (audio_client.app.state.content/'uploads'/result['url'].split('/')[-1]).read_bytes()==data

@pytest.mark.parametrize('pictures',[[],[(3,b'not an image')],[(3,b'x'*8_000_001)]])
def test_missing_or_invalid_embedded_cover_does_not_block_mp3(audio_client,pictures):
    login(audio_client)
    response=audio_client.post('/api/uploads/audio',files={'file':('song.mp3',mp3_bytes(pictures),'audio/mpeg')},headers=ORIGIN)
    assert response.status_code==200 and response.json().get('cover','')==''

def test_invalid_front_cover_falls_back_to_valid_embedded_picture(audio_client):
    login(audio_client)
    response=audio_client.post('/api/uploads/audio',files={'file':('song.mp3',mp3_bytes([(3,b'bad'),(4,picture_bytes('blue'))]),'audio/mpeg')},headers=ORIGIN)
    assert response.status_code==200 and response.json()['cover'].endswith('.webp')

def test_oversized_cover_dimensions_do_not_block_audio(audio_client):
    login(audio_client)
    response=audio_client.post('/api/uploads/audio',files={'file':('song.mp3',mp3_bytes([(3,picture_bytes('red',(4001,4000)))]),'audio/mpeg')},headers=ORIGIN)
    assert response.status_code==200 and response.json()['cover']==''

def test_embedded_palette_transparency_is_preserved(audio_client):
    login(audio_client)
    picture=Image.new('P',(10,10),0);picture.putpalette([255,0,0]+[0,0,0]*255)
    output=io.BytesIO();picture.save(output,format='PNG',transparency=0)
    response=audio_client.post('/api/uploads/audio',files={'file':('song.mp3',mp3_bytes([(3,output.getvalue())]),'audio/mpeg')},headers=ORIGIN)
    cover=audio_client.app.state.content/'uploads'/response.json()['cover'].split('/')[-1]
    with Image.open(cover) as image:assert image.convert('RGBA').getpixel((0,0))[3]==0

@pytest.fixture
def audio_client(tmp_path):
    initialize_admin(tmp_path/'secrets','owner','long-enough-test-password')
    with TestClient(create_app(tmp_path/'content',tmp_path/'secrets','http://testserver')) as client:
        yield client

def login(client):
    assert client.post('/api/auth/login',json={'username':'owner','password':'long-enough-test-password'},headers=ORIGIN).status_code==200

def test_audio_auth_origin_and_detected_extension(audio_client):
    file={'file':('../../danger.php',wav_bytes(),'application/octet-stream')}
    assert audio_client.post('/api/uploads/audio',files=file,headers=ORIGIN).status_code==401
    login(audio_client)
    assert audio_client.post('/api/uploads/audio',files=file,headers={'Origin':'https://evil.example'}).status_code==403
    assert audio_client.post('/api/uploads/audio',files=file).status_code==403
    response=audio_client.post('/api/uploads/audio',files=file,headers=ORIGIN)
    assert response.status_code==200
    data=response.json(); assert data['success'] and data['url'].endswith('.wav')
    saved=audio_client.app.state.content/'uploads'/data['url'].split('/')[-1]
    assert saved.read_bytes()==wav_bytes()

@pytest.mark.parametrize('data',[b'',b'not audio',b'ID3'+b'\0'*100,b'fLaC'+b'\0'*100,b'OggS'+b'\0'*100,b'\0\0\0\x14ftypM4A '+b'\0'*100])
def test_spoofed_audio_rejected(audio_client,data):
    login(audio_client)
    assert audio_client.post('/api/uploads/audio',files={'file':('song.mp3',data,'audio/mpeg')},headers=ORIGIN).status_code==422
    assert not (audio_client.app.state.content/'uploads').exists()

def test_truncated_audio_rejected():
    with pytest.raises(ValueError): audio_extension(wav_bytes()[:-20])

def test_flac_metadata_without_audio_frames_rejected():
    stream_info=b'\0\x10\0\x10'+b'\0'*6+((8000<<44)|(15<<36)|8000).to_bytes(8,'big')+b'\0'*16
    with pytest.raises(ValueError): audio_extension(b'fLaC\x80\0\0\x22'+stream_info)

def test_upload_and_request_limits(audio_client):
    login(audio_client)
    assert audio_client.post('/api/uploads/audio',files={'file':('large.wav',b'\0'*(MAX_AUDIO_BYTES+1),'audio/wav')},headers=ORIGIN).status_code==413
    assert audio_client.post('/api/uploads/audio',content=b'',headers={**ORIGIN,'Content-Length':str(MAX_REQUEST_BYTES+1)}).status_code==413
    assert audio_client.post('/api/config',content=iter([b'a'*(MAX_REQUEST_BYTES//2+1)]*2),headers=ORIGIN).status_code==413
    assert audio_client.post('/api/uploads',files={'file':('large.png',b'\0'*8_000_001,'image/png')},headers=ORIGIN).status_code==413

def test_music_config_preserves_cloud_playlist(audio_client):
    login(audio_client)
    assert audio_client.put('/api/config',json={'cloudMusicIds':['123','456']},headers=ORIGIN).status_code==200
    track={'id':'one','title':'Uploaded song','artist':'Artist','url':'/uploads/'+'a'*32+'.wav','cover':''}
    assert audio_client.put('/api/config',json={'uploadedMusic':[track]},headers=ORIGIN).status_code==200
    stored=audio_client.get('/api/config').json()['data']
    assert stored['uploadedMusic']==[track] and stored['cloudMusicIds']==['123','456']
    for bad in [None,{},[{}],[{**track,'url':'javascript:alert(1)'}],[{**track,'cover':'//evil.example/a'}],[{**track,'url':'/uploads/../../secrets.json'}],[{**track,'title':123}],[{**track,'extra':'unknown'}],[track,track]]:
        assert audio_client.put('/api/config',json={'uploadedMusic':bad},headers=ORIGIN).status_code==422
    assert audio_client.put('/api/config',json={'uploadedMusic':[]},headers=ORIGIN).status_code==200
    assert audio_client.get('/api/config').json()['data']['cloudMusicIds']==['123','456']
