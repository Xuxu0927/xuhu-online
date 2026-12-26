import type {Album} from '@/data/albums';
import {galleryViewMode,type GalleryViewMode} from '@/lib/gallery-view';

export type GalleryLocation={album:Album|null;mode:GalleryViewMode;index:number;zoom:boolean};
export function galleryRoot(mode:GalleryViewMode):GalleryLocation{
 return {album:null,mode,index:0,zoom:false};
}

// Existing photos have no ID. Reuse their immutable file names rather than the
// grid position, so adding a new photo at the front doesn't break a shared URL.
function photoName(url:string){
 return url.split(/[?#]/)[0].split('/').pop()||'image';
}
export function photoRef(album:Album,index:number){
 const photo=album.photos[index];
 if(!photo)return '';
 const name=photoName(photo.url);
 const occurrence=album.photos.slice(0,index).filter(p=>photoName(p.url)===name).length;
 return occurrence?occurrence+':'+name:name;
}
export function galleryHref(state:GalleryLocation){
 const {album,mode,index,zoom}=state;
 if(!album)return '/photowall';
 const params=new URLSearchParams({album:album.id,view:mode});
 if(album.photos[index]&&(mode==='single'||zoom||index>0)){
   params.set('photo',photoRef(album,index));
   if(zoom)params.set('zoom','1');
 }
 return '/photowall?'+params.toString();
}
export function readGalleryLocation(albums:Album[],search:string,preferred:GalleryViewMode):GalleryLocation{
 const params=new URLSearchParams(search),album=albums.find(item=>item.id===params.get('album'));
 if(!album)return galleryRoot(preferred);
 const mode=galleryViewMode(params.get('view')||preferred);
 const token=params.get('photo');
 let index=-1;
 if(token){
   const match=token.match(/^(\d+):(.*)$/);
   let remaining=match?Number(match[1]):0;
   const name=match?match[2]:token;
   index=album.photos.findIndex(photo=>photoName(photo.url)===name&&remaining--===0);
 }
 return {album,mode,index:Math.max(0,index),zoom:index>=0&&params.get('zoom')==='1'};
}
