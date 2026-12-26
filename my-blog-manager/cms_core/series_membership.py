"""Move published articles and their drafts without deleting any media."""
import uuid
from urllib.parse import quote
from pathlib import Path
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, field_validator
from .models import ArticleInput, ChapterInput, validate_collection
from .storage import safe_path, read_json, write_json, atomic_write, lock


class MembershipInput(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    articleId: str
    seriesId: str | None

    @field_validator('articleId')
    @classmethod
    def article_id(cls,value):
        return ArticleInput.bounded_id(value)

    @field_validator('seriesId')
    @classmethod
    def series_id(cls,value):
        return ChapterInput.valid_series(value) if value is not None else None


def move_membership(root: Path, payload: MembershipInput, document, serialize):
    with lock(root):
        identifier=payload.articleId
        groups=read_json(root/'series.json',[])
        if payload.seriesId is not None and not any(group['id']==payload.seriesId for group in groups):
            raise HTTPException(422,'Series not found')
        post=safe_path(root,'posts',identifier,'.md')
        chapter=safe_path(root,'chapters',identifier,'.md')
        if post.exists() and chapter.exists():raise HTTPException(409,'Article identifier collision')
        if not post.exists() and not chapter.exists():raise HTTPException(404,'Published article not found')
        old_kind='chapter' if chapter.exists() else 'post'
        kind='chapter' if payload.seriesId is not None else 'post'
        source=chapter if old_kind=='chapter' else post
        destination=chapter if kind=='chapter' else post
        data=document(source,old_kind)
        old_series=data.get('seriesId')
        def converted(value):
            result={**value,'type':kind}
            if kind=='chapter':result['seriesId']=payload.seriesId
            else:result.pop('seriesId',None)
            model=ChapterInput if kind=='chapter' else ArticleInput
            model.model_validate({key:value for key,value in result.items() if key in model.model_fields})
            return result
        value=converted(data)
        # Legacy and typed drafts can coexist only if they belong to different resources.
        drafts=[]
        for path in [safe_path(root,'drafts',old_kind+'-'+identifier,'.json'),safe_path(root,'drafts',identifier,'.json')]:
            if path.exists():
                draft=read_json(path)
                if draft.get('type','post')==old_kind:
                    if draft.get('id')!=identifier or (old_kind=='chapter' and draft.get('seriesId')!=old_series):
                        raise HTTPException(409,'Draft ownership collision')
                    drafts.append((path,draft))
        if len(drafts)>1:raise HTTPException(409,'Duplicate article drafts')
        draft_value=converted(drafts[0][1]) if drafts else None
        target_draft=safe_path(root,'drafts',kind+'-'+identifier,'.json')
        if target_draft.exists() and not any(path==target_draft for path,_ in drafts):
            raise HTTPException(409,'Destination draft already exists')
        legacy=safe_path(root,'drafts',identifier,'.json')
        if legacy.exists() and read_json(legacy).get('type','post')==kind and not any(path==legacy for path,_ in drafts):
            raise HTTPException(409,'Destination legacy draft already exists')
        redirects_path=root/'post-redirects.json'
        redirects=read_json(redirects_path,{})
        slug=quote(identifier,safe='')
        expected=f'/series/{old_series}/{slug}' if old_kind=='chapter' else None
        if identifier in redirects and redirects[identifier]!=expected:
            raise HTTPException(409,'Existing redirect belongs to another resource')
        for group in groups:
            # Repeated assignments preserve the chapter's existing order.
            if group['id']==payload.seriesId:
                if identifier not in group['articleIds']:group['articleIds'].append(identifier)
            else:group['articleIds']=[item for item in group['articleIds'] if item!=identifier]
        groups=validate_collection('series',groups)
        if kind=='chapter':redirects[identifier]=f'/series/{payload.seriesId}/{slug}'
        else:redirects.pop(identifier,None)
        paths={source,destination,root/'series.json',redirects_path}
        if drafts:paths.update([drafts[0][0],target_draft])
        previous={path:path.read_bytes() if path.exists() else None for path in paths}
        backup=root/'.membership-backups'/uuid.uuid4().hex
        backup.mkdir(parents=True)
        for path,content in previous.items():
            if content is not None:
                saved=backup/path.relative_to(root)
                saved.parent.mkdir(parents=True,exist_ok=True)
                saved.write_bytes(content)
        try:
            atomic_write(destination,serialize(value))
            if drafts:write_json(target_draft,draft_value)
            write_json(root/'series.json',groups)
            write_json(redirects_path,redirects)
            if source!=destination:source.unlink()
            if drafts and drafts[0][0]!=target_draft:drafts[0][0].unlink()
        except OSError:
            for path,content in previous.items():
                if content is None:path.unlink(missing_ok=True)
                else:atomic_write(path,content.decode('utf8'))
            raise HTTPException(500,'Membership update failed; original content restored') from None
        return {'success':True,'articleId':identifier,'seriesId':payload.seriesId}
