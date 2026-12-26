export type GalleryViewMode='grid'|'single'|'masonry';
export const GALLERY_VIEW_KEY='xh-gallery-view';
export function galleryViewMode(value:unknown):GalleryViewMode{return value==='single'||value==='masonry'?value:'grid';}
export function galleryPhotoIndex(index:number,length:number):number{return Math.max(0,Math.min(Math.max(0,length-1),index));}
