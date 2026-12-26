import {expect,it} from 'vitest';
import {galleryHref,readGalleryLocation} from '../app/photowall/gallery-location';
const album={id:'雪山 & 湖',title:'山',description:'',cover:'',date:'',photos:[{url:'/uploads/a.webp'},{url:'/uploads/b.webp'}]};
it('restores a shared lightbox by file, even when newer pictures are prepended',()=>{
 const href=galleryHref({album,index:1,mode:'masonry',zoom:true});
 const reordered={...album,photos:[{url:'/uploads/c.webp'},...album.photos]};
 const restored=readGalleryLocation([reordered],new URL(href,'https://local').search,'single');
 expect(restored).toEqual({album:reordered,index:2,mode:'masonry',zoom:true});
});
it('falls back when photo or album disappears and preserves the preferred view',()=>{
 const params=new URLSearchParams({album:album.id,photo:'gone.webp',zoom:'1'});
 expect(readGalleryLocation([album],params.toString(),'single')).toEqual({album,index:0,mode:'single',zoom:false});
 expect(readGalleryLocation([],params.toString(),'grid').album).toBeNull();
});
