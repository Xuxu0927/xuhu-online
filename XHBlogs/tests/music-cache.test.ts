import {afterEach,expect,it,vi} from 'vitest';
import {createMusicCache} from '../lib/music-cache';
afterEach(()=>vi.useRealTimers());
it('shares pending loads and expires metadata',async()=>{
 vi.useFakeTimers();let resolve!:(value:{error?:string})=>void;
 const load=vi.fn(()=>new Promise<{error?:string}>(done=>resolve=done));
 const cache=createMusicCache(load,{isError:v=>Boolean(v.error),ttlMs:100});
 const first=cache.get('1'),second=cache.get('1');await Promise.resolve();
 expect(load).toHaveBeenCalledTimes(1);resolve({});await Promise.all([first,second]);
 await cache.get('1');expect(load).toHaveBeenCalledTimes(1);
 vi.advanceTimersByTime(101);const third=cache.get('1');await Promise.resolve();expect(load).toHaveBeenCalledTimes(2);resolve({});await third;
});
it('bounds entries and briefly caches negative results',async()=>{
 vi.useFakeTimers();const load=vi.fn(async()=>({error:'unavailable'}));
 const cache=createMusicCache(load,{maxEntries:2,errorTtlMs:10,isError:v=>Boolean(v.error)});
 await cache.get('1');await cache.get('1');expect(load).toHaveBeenCalledTimes(1);
 vi.advanceTimersByTime(11);await cache.get('1');expect(load).toHaveBeenCalledTimes(2);
 await cache.get('2');await cache.get('3');expect(cache.size).toBe(2);
});
