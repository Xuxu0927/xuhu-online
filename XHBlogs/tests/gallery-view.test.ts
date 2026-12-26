import {it,expect} from 'vitest';
import {galleryViewMode,galleryPhotoIndex} from '../lib/gallery-view';
it('validates persisted gallery modes and falls back safely',()=>{expect(galleryViewMode('single')).toBe('single');expect(galleryViewMode('masonry')).toBe('masonry');for(const value of [null,undefined,'grid','unsupported',{},''])expect(galleryViewMode(value)).toBe('grid');});
it('bounds single-photo navigation for empty, one-photo and shrinking lists',()=>{expect(galleryPhotoIndex(0,0)).toBe(0);expect(galleryPhotoIndex(5,1)).toBe(0);expect(galleryPhotoIndex(-1,3)).toBe(0);expect(galleryPhotoIndex(5,3)).toBe(2);expect(galleryPhotoIndex(1,3)).toBe(1);});
