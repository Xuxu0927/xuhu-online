"""Ordered collections reference published articles without copying their content."""
import re
from urllib.parse import urlsplit
from pydantic import BaseModel,ConfigDict,Field,field_validator
from .storage import IDENTIFIER

class SeriesInput(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    id: str=Field(pattern=r'^[a-z0-9][a-z0-9_-]{0,119}$')
    title: str=Field(min_length=1,max_length=120)
    description: str=Field(default='',max_length=2000)
    cover: str=Field(default='',max_length=2000)
    articleIds: list[str]=Field(default_factory=list,max_length=1000)

    @field_validator('title')
    @classmethod
    def title_required(cls,value):
        if not value.strip():raise ValueError('请填写专栏名称')
        return value.strip()

    @field_validator('articleIds')
    @classmethod
    def bounded_articles(cls,value):
        if len(value)!=len(set(value)) or any(not IDENTIFIER.fullmatch(identifier) for identifier in value):raise ValueError('文章标识无效或重复')
        return value

    @field_validator('cover')
    @classmethod
    def safe_cover(cls,value):
        if not value:return value
        if re.fullmatch(r'/(?:images/[A-Za-z0-9/_-]+|uploads/(?:[a-f0-9]{32}(?:-r\d+(?:-(?:640|960))?)?|scenery-[a-f0-9]{32}(?:-640|-960)?|(?:articles|about|chapters)/[\w-]{1,120}/[a-f0-9]{32}(?:-r\d+(?:-(?:640|960))?)?))\.(?:jpg|jpeg|png|webp|gif)',value):return value
        parsed=urlsplit(value)
        if parsed.scheme in ('http','https') and parsed.hostname and not parsed.username and not parsed.password and not any(ord(char)<32 for char in value):return value
        raise ValueError('专栏封面地址无效')

def validate_series(values):
    if len(values)>200:raise ValueError('最多创建200个专栏')
    result=[SeriesInput.model_validate(item).model_dump() for item in values]
    if len({item['id'] for item in result})!=len(result):raise ValueError('专栏标识重复')
    return result
