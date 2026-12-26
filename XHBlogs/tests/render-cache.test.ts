import {it,expect,vi} from 'vitest';
import {AsyncRenderCache} from '../lib/render-cache';
it('shares in-flight render, invalidates by content and never retains failures',async()=>{
 const cache=new AsyncRenderCache(2,1000),render=vi.fn(async()=>'<p>first</p>');
 expect(await Promise.all([cache.get('first',render),cache.get('first',render)])).toEqual(['<p>first</p>','<p>first</p>']);expect(render).toHaveBeenCalledTimes(1);
 expect(await cache.get('changed',async()=>'<p>changed</p>')).toContain('changed');
 await expect(cache.get('error',async()=>{throw Error('broken');})).rejects.toThrow();
 expect(await cache.get('error',async()=>'recovered')).toBe('recovered');
});
it('bounds entries and total bytes, keeps oversized content uncached',async()=>{
 const cache=new AsyncRenderCache(2,40),render=vi.fn(async()=>'abc');
 await cache.get('a',render);await cache.get('b',render);await cache.get('c',render);await cache.get('a',render);expect(render).toHaveBeenCalledTimes(4);
 const large=vi.fn(async()=>'x'.repeat(100));await cache.get('big',large);await cache.get('big',large);expect(large).toHaveBeenCalledTimes(2);
 cache.clear();await cache.get('a',render);expect(render).toHaveBeenCalledTimes(5);
});
