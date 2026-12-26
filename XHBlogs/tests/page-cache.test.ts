import {it,expect,vi} from 'vitest';
const Handler=require('../runtime-cache-handler.cjs');
const key=(path:string)=>'/route-cache/APP_PAGE/'+'a'.repeat(64)+'/$'+path;
it('retains reading pages across quiet intervals without extending other cache entries',async()=>{
 vi.useFakeTimers();
 try {
  const cache=new Handler();await cache.revalidateTag([]);await cache.get(key('/posts/example'));await cache.get(key('/music'));
  const data={kind:'APP_PAGE',html:'cached'};
  await cache.set(key('/posts/example'),data);await cache.set(key('/music'),data);
  vi.advanceTimersByTime(6*60*1000);
  expect((await cache.get(key('/posts/example'))).value.html).toBe('cached');
  expect(await cache.get(key('/music'))).toBeNull();
  vi.advanceTimersByTime(25*60*1000);
  expect(await cache.get(key('/posts/example'))).toBeNull();
 }finally{vi.useRealTimers();}
});
it('caches scoped public pages only and invalidates concurrent stale writes',async()=>{
 const first=new Handler();await first.revalidateTag([]);await first.get(key('/posts'));
 await first.set(key('/posts'),{kind:'APP_PAGE',html:'published',headers:{},status:200},{});
 expect((await first.get(key('/posts'))).value.html).toBe('published');
 for(const path of ['/admin','/api/config','/uploads/private']){await first.set(key(path),{kind:'APP_PAGE',html:'secret'},{});expect(await first.get(key(path))).toBeNull();}
 const oldRequest=new Handler();await oldRequest.get(key('/series'));
 await new Handler().revalidateTag(['_N_T_/layout']);
 await oldRequest.set(key('/series'),{kind:'APP_PAGE',html:'outdated'},{});
 expect(await new Handler().get(key('/series'))).toBeNull();
 const fresh=new Handler();await fresh.get(key('/series'));await fresh.set(key('/series'),{kind:'APP_PAGE',html:'new'},{});expect((await fresh.get(key('/series'))).value.html).toBe('new');
});
it('does not cache cookies, errors or oversized pages and keeps opaque route owners separate',async()=>{
 const cache=new Handler();await cache.revalidateTag([]);
 await cache.set(key('/posts'),{kind:'APP_PAGE',html:'private',headers:{'set-cookie':'secret=1'}},{});expect(await cache.get(key('/posts'))).toBeNull();
 await cache.set(key('/posts'),{kind:'APP_PAGE',html:'missing',status:404},{});expect(await cache.get(key('/posts'))).toBeNull();
 await cache.set(key('/posts'),{kind:'APP_PAGE',html:'x'.repeat(9*1024*1024)},{});expect(await cache.get(key('/posts'))).toBeNull();
 await cache.set(key('/posts'),{kind:'APP_PAGE',html:'owner-a'},{});
 expect(await cache.get(key('/posts').replace('a'.repeat(64),'b'.repeat(64)))).toBeNull();
});
