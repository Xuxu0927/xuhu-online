from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .storage import IDENTIFIER

class ArticleInput(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id: str
    type: Literal['post','about']='post'
    title: str = Field(default='',max_length=300)
    content: str = Field(default='',max_length=1_000_000)
    description: str = Field(default='',max_length=2000)
    date: str=''
    tags: list[str]=Field(default_factory=list,max_length=50)
    cover: str=''
    mood: str=''
    commentsEnabled: bool=Field(default=True,strict=True)
    pinned: bool=Field(default=False,strict=True)
    hidden: bool=Field(default=False,strict=True)
    featured: bool=Field(default=True,strict=True)
    outline: bool | None=Field(default=None,strict=True)
    expectedVersion: str | None=Field(default=None,max_length=64,exclude=True)
    @field_validator('id')
    @classmethod
    def bounded_id(cls,value):
        if not IDENTIFIER.fullmatch(value): raise ValueError('Invalid content identifier')
        return value

class ChapterInput(ArticleInput):
    type: Literal['chapter']='chapter'
    seriesId: str

    @field_validator('seriesId')
    @classmethod
    def valid_series(cls,value):
        import re
        if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,119}',value):raise ValueError('Invalid series ID')
        return value

class MomentInput(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id: str
    date: str=''
    content: str=Field(default='',max_length=100000)
    location: str=Field(default='',max_length=200)
    images: list[str]=Field(default_factory=list,max_length=20)
    @field_validator('id')
    @classmethod
    def bounded_id(cls,value): return ArticleInput.bounded_id(value)

class OperationInput(BaseModel):
    model_config=ConfigDict(extra='forbid')
    operationId: str=Field(pattern=r'^[\w-]{1,120}$')
    kind: Literal['publish']
    resourceId: str=Field(pattern=r'^[\w-]{1,120}$')
    payload: dict
    expectedVersion: str | None=Field(default=None,max_length=64)

class OperationBatch(BaseModel):
    operations: list[OperationInput]=Field(max_length=100)

class Friend(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id: str
    name: str
    url: str
    description: str=''
    avatar: str=''
    themeColor: str='rgba(99,102,241,0.5)'

class Project(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id: str
    name: str
    description: str=''
    icon: str=''
    githubUrl: str=''
    tags: list[str]=Field(default_factory=list)
    category: Literal['mine','other']='mine'

class Photo(BaseModel):
    model_config=ConfigDict(extra='forbid')
    url: str
    caption: str=''

class Album(BaseModel):
    model_config=ConfigDict(extra='forbid')
    id: str
    title: str
    description: str=''
    cover: str=''
    date: str=''
    photos: list[Photo]=Field(default_factory=list,max_length=5000)

def validate_collection(name: str, values: list[dict]):
    if name=='series':
        from .series import validate_series
        return validate_series(values)
    import re
    def safe_url(value):
        if value.startswith(('https://','http://')):return True
        return bool(re.fullmatch(r'/(?:uploads/[a-zA-Z0-9_-]+\.(?:jpg|png|webp|gif)|images/(?:site|backgrounds)/[a-zA-Z0-9_-]+\.(?:jpg|png|webp|gif))',value))
    model={'albums':Album,'friends':Friend,'projects':Project}[name]
    result=[]
    for item in values:
        normalized=model.model_validate(item).model_dump()
        for key in ['url','githubUrl','avatar','cover']:
            url=normalized.get(key,'')
            if url and not safe_url(url):raise ValueError('Unsafe collection URL')
        if name=='albums':
            for photo in normalized['photos']:
                if not safe_url(photo['url']):raise ValueError('Unsafe image URL')
        result.append(normalized)
    return result

class GiscusConfig(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    enabled: bool=False
    repo: str=Field(default='',max_length=200)
    repoId: str=Field(default='',max_length=100)
    category: str=Field(default='',max_length=100)
    categoryId: str=Field(default='',max_length=100)

    @field_validator('repo')
    @classmethod
    def valid_repo(cls,value):
        import re
        if value and not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',value): raise ValueError('Invalid comment repository')
        return value

class UploadedMusicTrack(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    id: str=Field(min_length=1,max_length=120)
    title: str=Field(min_length=1,max_length=300)
    artist: str=Field(max_length=300)
    url: str=Field(min_length=1,max_length=2000)
    cover: str=Field(max_length=2000)
    lyric: str=Field(default='',max_length=100000)

    @field_validator('id')
    @classmethod
    def bounded_id(cls,value): return ArticleInput.bounded_id(value)

    @field_validator('url','cover')
    @classmethod
    def safe_media_url(cls,value,info):
        import re
        from urllib.parse import urlsplit
        if not value and info.field_name=='cover': return value
        if re.search(r'[\x00-\x20\\]',value): raise ValueError('Unsafe music URL')
        if value.startswith('/') and not value.startswith('//'):
            if info.field_name=='url' and not re.fullmatch(r'/uploads/[a-f0-9]{32}\.(mp3|wav|ogg|m4a|flac)',value):
                raise ValueError('Invalid uploaded audio URL')
            if any(segment in ('.','..') for segment in value.split('/')): raise ValueError('Unsafe music URL')
            return value
        parts=urlsplit(value)
        if parts.scheme not in ('http','https') or not parts.hostname or parts.username or parts.password:
            raise ValueError('Unsafe music URL')
        return value

READING_SIZE_KEYS = {'desktopBodyPx', 'desktopEquationPx', 'mobileBodyPx', 'mobileEquationPx'}

def validate_config(payload: dict):
    import re
    for key in READING_SIZE_KEYS & payload.keys():
        if type(payload[key]) is not int or not 16 <= payload[key] <= 30:
            raise ValueError('Reading size must be an integer from 16 to 30 px')
    if 'defaultFont' in payload:
        if not isinstance(payload['defaultFont'],str) or payload['defaultFont'] not in {'source-han','system','song','kai'}: raise ValueError('Invalid default font')
    if 'commentPages' in payload:
        pages=payload['commentPages']
        allowed={'home','posts','moments','projects','music','gallery','friends','about','archives','series'}
        if not isinstance(pages,dict) or set(pages)-allowed or not all(type(value) is bool for value in pages.values()): raise ValueError('Invalid page comment settings')
    if 'uploadedMusic' in payload:
        tracks=payload['uploadedMusic']
        if not isinstance(tracks,list) or len(tracks)>1000: raise ValueError('Invalid uploaded music list')
        normalized=[UploadedMusicTrack.model_validate(track) for track in tracks]
        if len({track.id for track in normalized})!=len(normalized): raise ValueError('Duplicate music IDs')
    strings={'title','faviconUrl','authorName','bio','navTitle','navSuffix','navAfter','avatarUrl','defaultPostCover','photoWallImage','chatterTitle','chatterDescription','buildDate','friendLinkApplyFormat','siteUrl'}
    strings.update({'seriesTitle','postsTitle','momentsTitle','projectsTitle','musicTitle','galleryTitle','friendsTitle','aboutTitle','archivesTitle','aboutIntroLabel','aboutActivityLabel','friendApplyTitle','friendApplyDescription'})
    for key in strings & payload.keys():
        if not isinstance(payload[key],str) or len(payload[key])>20000: raise ValueError('Invalid string setting')
    for key in {'useGradient','enableLevelSystem','enableEffects'} & payload.keys():
        if not isinstance(payload[key],bool): raise ValueError('Invalid boolean setting')
    for key in {'bgImages','themeColors','cloudMusicIds','danmakuList'} & payload.keys():
        if not isinstance(payload[key],list) or len(payload[key])>1000 or not all(isinstance(v,str) and len(v)<2000 for v in payload[key]): raise ValueError('Invalid list setting')
    def safe_url(value):
        if value and not (value.startswith('https://') or value.startswith('http://') or (value.startswith('/') and not value.startswith('//'))): raise ValueError('Unsafe URL')
    for key in {'faviconUrl','avatarUrl','defaultPostCover','photoWallImage','siteUrl'} & payload.keys(): safe_url(payload[key])
    for value in payload.get('bgImages',[]): safe_url(value)
    for key in {'social','counts','giscusConfig','icpConfig'} & payload.keys():
        if not isinstance(payload[key],dict): raise ValueError('Invalid object setting')
    if 'giscusConfig' in payload: GiscusConfig.model_validate(payload['giscusConfig'])
    if 'footerBadges' in payload:
        if not isinstance(payload['footerBadges'],list): raise ValueError('Invalid badges')
        for badge in payload['footerBadges']:
            if not isinstance(badge,dict) or not all(isinstance(badge.get(key,''),str) for key in ['name','color','svg']): raise ValueError('Invalid badge')
            svg=badge.get('svg','')
            if re.search(r'<\s*(?!/?(?:path|circle|rect|line|polyline|polygon|g)\b)[a-z]',svg,re.I) or re.search(r'\bon\w+\s*=|href\s*=|style\s*=',svg,re.I): raise ValueError('Unsafe badge SVG')
