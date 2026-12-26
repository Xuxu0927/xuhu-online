import {expect,it} from 'vitest';
import {localImageVariants} from '../lib/site-images';

it('uses only promised upload sizes and the real original width',()=>{
 const base=`/uploads/articles/post-one/${'a'.repeat(32)}-r1400`;
 expect(localImageVariants(base+'.webp')).toBe(`${base}-640.webp 640w, ${base}-960.webp 960w, ${base}.webp 1400w`);
 const small=`/uploads/${'b'.repeat(32)}-r120.webp`;
 expect(localImageVariants(small)).toBe(`${small} 120w`);
 expect(localImageVariants(`/uploads/${'a'.repeat(32)}.png`)).toBeUndefined();
 expect(localImageVariants('/uploads/old-photo.webp')).toBeUndefined();
});

it('supports classified URLs with Unicode article IDs',()=>{
 expect(localImageVariants('/uploads/articles/通信原理/'+ 'a'.repeat(32)+'-r1400.webp')).toContain('-640.webp 640w');
});

it('serves responsive images for own-domain upload URLs only',()=>{
 const image='/uploads/'+ 'a'.repeat(32)+'-r1400.webp';
 expect(localImageVariants('https://xuhu.online'+image)).toBe(localImageVariants(image)?.split(', ').map(value=>'https://xuhu.online'+value).join(', '));
 expect(localImageVariants('https://example.com'+image)).toBeUndefined();
});
