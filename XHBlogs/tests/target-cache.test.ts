import {it,expect,vi} from 'vitest';
import {invalidateContent} from '../lib/invalidation';
const Handler=require('../runtime-cache-handler.cjs');
const key=(path:string)=>'/route-cache/APP_PAGE/'+'a'.repeat(64)+'/$'+path;
it('evicts only published routes and section descendants',async()=>{
 const cache=new Handler();await cache.revalidateTag([]);
 for(const route of ['/posts/a','/posts/b','/series/x','/series/xy/a','/series/x/a','/index','/music']){
  await cache.get(key(route));await cache.set(key(route),{kind:'APP_PAGE',html:'ok'});
 }
 await cache.revalidateTag(['_N_T_/posts/a','_N_T_/series/x/layout','_N_T_/']);
 for(const route of ['/posts/a','/series/x','/series/x/a','/index'])expect(await cache.get(key(route))).toBeNull();
 for(const route of ['/posts/b','/series/xy/a','/music'])expect(await cache.get(key(route))).toBeTruthy();
});
it('skips draft edits, invalidates only successfully published content',async()=>{
 const fn=vi.fn();
 await invalidateContent(['drafts'],'https://example.com/',new Response(),fn);
 expect(fn).not.toHaveBeenCalled();
 await invalidateContent(['operations'],'https://example.com/',Response.json({results:[{type:'post',id:'one',success:true},{type:'post',id:'two',success:false}]}),fn);
 expect(fn.mock.calls.map(c=>c[0])).toEqual(['/','/posts','/timeline','/about','/posts/one']);
});
