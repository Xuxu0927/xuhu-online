import {afterEach,expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
import {GET} from '../app/api/music/route';
import {GET as getLyrics} from '../app/api/music/lyrics/route';
afterEach(()=>vi.restoreAllMocks());
it('fetches metadata separately from lazily requested lyrics and reuses the same lyric',async()=>{
 const fetch=vi.spyOn(globalThis,'fetch').mockImplementation(async input=>new Response(JSON.stringify(String(input).includes('/lyric')?{lrc:{lyric:'[00:01]歌词'}}:{songs:[{name:'歌'}]})));
 const metadata=await GET(new NextRequest('https://local/api/music?ids=991003&metadata=1'));
 expect((await metadata.json())[0]).not.toHaveProperty('lrc');
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(String(fetch.mock.calls[0][0])).toContain('/detail/');
 for(const _ of [1,2])expect(await (await getLyrics(new NextRequest('https://local/api/music/lyrics?cloud=991003'))).json()).toEqual({lrc:'[00:01]歌词'});
 expect(fetch).toHaveBeenCalledTimes(2);
});
it('rejects malformed or oversized song batches before contacting upstream',async()=>{
 const fetch=vi.spyOn(globalThis,'fetch');
 for(const ids of [',','1,x',Array(21).fill('1').join(',')])expect((await GET(new NextRequest(`https://local/api/music?ids=${encodeURIComponent(ids)}`))).status).toBe(400);
 expect(fetch).not.toHaveBeenCalled();
});
it('shares requests across batches and returns cacheable successful metadata',async()=>{
 const fetch=vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>new Response(JSON.stringify(String(input).includes('/lyric')?{lrc:{lyric:'[00:01]歌词'}}:{songs:[{name:'歌',artists:[{name:'歌手'}],album:{picUrl:'/cover.webp'}}]})));
 const [a,b]=await Promise.all([GET(new NextRequest('https://local/api/music?ids=991001')),GET(new NextRequest('https://local/api/music?ids=991001'))]);
 expect(fetch).toHaveBeenCalledTimes(2);expect(await a.json()).toEqual(await b.json());expect(a.headers.get('Cache-Control')).toContain('max-age=60');
});
it('does not leak upstream errors or cache failures in browsers',async()=>{
 vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('private server diagnostic'));
 const response=await GET(new NextRequest('https://local/api/music?ids=991002'));
 expect(await response.json()).toEqual([{id:'991002',error:'unavailable'}]);expect(response.headers.get('Cache-Control')).toBe('no-store');
});
