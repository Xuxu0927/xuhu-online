import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {GET,HEAD} from '../app/uploads/[...path]/route';
import {proxyCms} from '../lib/cms-proxy';

let root:string;
const name='a'.repeat(32)+'.wav';
beforeEach(()=>{root=fs.mkdtempSync(path.join(os.tmpdir(),'audio-uploads-'));fs.mkdirSync(path.join(root,'uploads'));fs.writeFileSync(path.join(root,'uploads',name),'0123456789');vi.stubEnv('CONTENT_ROOT',root);});
afterEach(()=>{fs.rmSync(root,{recursive:true,force:true});vi.unstubAllEnvs();vi.restoreAllMocks();});
const context=(file=name)=>({params:Promise.resolve({path:[file]})});
const request=(range?:string)=>new Request(`http://localhost/uploads/${name}`,{headers:range?{Range:range}:undefined});

it('serves audio with correct MIME, length and HEAD metadata',async()=>{
 const response=await GET(request(),context());expect(response.status).toBe(200);expect(response.headers.get('content-type')).toBe('audio/wav');expect(response.headers.get('accept-ranges')).toBe('bytes');expect(await response.text()).toBe('0123456789');
 const head=await HEAD(request(),context());expect(head.headers.get('content-length')).toBe('10');expect(await head.text()).toBe('');
});
it.each([['bytes=2-4','234','bytes 2-4/10'],['bytes=7-','789','bytes 7-9/10'],['bytes=-3','789','bytes 7-9/10'],['bytes=7-999','789','bytes 7-9/10']])('supports seeking range %s',async(range,body,contentRange)=>{
 const response=await GET(request(range),context());expect(response.status).toBe(206);expect(response.headers.get('content-range')).toBe(contentRange);expect(response.headers.get('content-length')).toBe(String(body.length));expect(await response.text()).toBe(body);
});
it.each(['bytes=10-','bytes=4-2','bytes=-0','bytes=0-1,4-5','items=0-1','bytes=-','bytes=9007199254740993-'])('rejects invalid range %s',async(range)=>{
 const response=await GET(request(range),context());expect(response.status).toBe(416);expect(response.headers.get('content-range')).toBe('bytes */10');expect(response.headers.get('cache-control')).toBe('no-store');
});
it('keeps images accessible and rejects traversal or executable paths',async()=>{
 const image='b'.repeat(32)+'.png';fs.writeFileSync(path.join(root,'uploads',image),'image');
 expect((await GET(request(),context(image))).headers.get('content-type')).toBe('image/png');
 for(const file of ['../site.json','a.php','c'.repeat(32)+'.mp3']){const response=await GET(request(),context(file));expect(response.status).toBe(404);expect(response.headers.get('cache-control')).toBe('no-store');}
});
it('allows audio proxy route and bounds bodies without Content-Length',async()=>{
 const fetch=vi.spyOn(globalThis,'fetch').mockResolvedValue(Response.json({success:true,url:'/uploads/test.wav'}));
 const response=await proxyCms(new Request('http://localhost/api/cms/uploads/audio',{method:'POST',body:'audio',headers:{Origin:'http://localhost'}}),['uploads','audio']);expect(response.status).toBe(200);expect(fetch.mock.calls[0][0].toString()).toContain('/api/uploads/audio');
 fetch.mockClear();const oversized=new Uint8Array(32*1024*1024+1);
 expect((await proxyCms(new Request('http://localhost/api/cms/uploads/audio',{method:'POST',body:oversized}),['uploads','audio'])).status).toBe(413);expect(fetch).not.toHaveBeenCalled();
});

it('serves width-marked upload thumbnails through classified URLs',async()=>{
 const image='b'.repeat(32)+'-r1400-640.webp';fs.writeFileSync(path.join(root,'uploads',image),'thumbnail');
 const ctx={params:Promise.resolve({path:['articles','post-one',image]})};
 const response=await GET(request(),ctx);expect(response.status).toBe(200);expect(response.headers.get('content-type')).toBe('image/webp');expect(await response.text()).toBe('thumbnail');
});
