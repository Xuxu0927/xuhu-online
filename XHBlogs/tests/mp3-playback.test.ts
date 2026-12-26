import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {GET,HEAD} from '../app/uploads/[...path]/route';

const name='a'.repeat(32)+'.mp3';
let root:string;
beforeEach(()=>{
  root=fs.mkdtempSync(path.join(os.tmpdir(),'mp3-playback-'));
  fs.mkdirSync(path.join(root,'uploads'));
  vi.stubEnv('CONTENT_ROOT',root);
});
afterEach(()=>{vi.unstubAllEnvs();fs.rmSync(root,{recursive:true,force:true});});
const write=(data:Buffer)=>fs.writeFileSync(path.join(root,'uploads',name),data);
function serve(headers:Record<string,string>={},head=false,segments=['playback',name]) {
  const request=new Request('http://localhost/uploads/'+segments.join('/'),{headers,method:head?'HEAD':'GET'});
  return (head?HEAD:GET)(request,{params:Promise.resolve({path:segments})});
}
const bytes=async(response:Response)=>Buffer.from(await response.arrayBuffer());

// A short Xing frame followed by a larger, padded audio frame at 44.1 kHz.
const xing=Buffer.alloc(208);
xing.write('fffb5000','hex');
xing.write('Xing',36);
const music=Buffer.alloc(1045,0x42);
music.write('fffbe244','hex');
const audio=Buffer.concat([xing,music]);
function tagged(version=3,footer=false) {
  const tag=Buffer.alloc(17027);
  tag.write('APIC');
  tag.writeUInt32BE(version===4?0x010479:tag.length-10,4);
  const n=tag.length;
  const header=Buffer.from([73,68,51,version,0,footer?16:0,n>>21,(n>>14)&127,(n>>7)&127,n&127]);
  const tail=footer?Buffer.concat([Buffer.from('3DI'),header.subarray(3)]):Buffer.alloc(0);
  return Buffer.concat([header,tag,tail,audio]);
}

it.each([[3,false],[4,false],[4,true]] as const)('serves v2.%i with footer=%s from the first Xing frame and leaves downloads intact',async(version,footer)=>{
  const original=tagged(version,footer);
  write(original);
  const response=await serve();
  expect(response.status).toBe(200);
  expect(response.headers.get('content-length')).toBe(String(audio.length));
  expect(response.headers.get('content-type')).toBe('audio/mpeg');
  expect(await bytes(response)).toEqual(audio);
  expect(await bytes(await serve({},false,[name]))).toEqual(original);
});

it('uses playback coordinates for HEAD, seeking, suffixes, invalid ranges and changed validators',async()=>{
  write(tagged(4,true));
  const head=await serve({},true);
  expect(head.headers.get('content-length')).toBe(String(audio.length));
  expect(await head.text()).toBe('');
  const etag=head.headers.get('etag');
  expect(etag).toBeTruthy();
  for(const [range,start,end] of [['0-1',0,1],['206-212',206,212],['208-',208,1252],['-8',1245,1252],['1252-9999',1252,1252]] as const) {
    const res=await serve({Range:'bytes='+range,'If-Range':etag!});
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes '+start+'-'+end+'/1253');
    expect(res.headers.get('content-length')).toBe(String(end-start+1));
    expect(await bytes(res)).toEqual(audio.subarray(start,end+1));
  }
  const invalid=await serve({Range:'bytes=1253-'});
  expect(invalid.status).toBe(416);
  expect(invalid.headers.get('content-range')).toBe('bytes */1253');
  const changed=await serve({Range:'bytes=2-3','If-Range':'"old"'});
  expect(changed.status).toBe(200);
  expect(await bytes(changed)).toEqual(audio);
});

it('falls back to the complete file for unknown or inconsistent headers and missing frames',async()=>{
  const malformed=[
    audio,tagged().subarray(0,9),tagged().subarray(0,-1),
    tagged().fill(0x80,6,7),tagged().fill(127,6,10),tagged().fill(0x10,5,6),
    tagged(4,true).fill(0,17037,17040),tagged().fill(0,17037,17041),
    tagged().fill(0,17037+xing.length,17041+xing.length)
  ];
  for(const source of malformed){
    write(source);
    const res=await serve({Range:'bytes=0-9'});
    expect(res.headers.get('content-range')).toBe('bytes 0-'+Math.min(9,source.length-1)+'/'+source.length);
    expect(await bytes(res)).toEqual(source.subarray(0,10));
  }
});

it('limits the new namespace to canonical local MP3 names',async()=>{
  write(audio);
  const image=name.replace('.mp3','.jpg');
  fs.writeFileSync(path.join(root,'uploads',image),'image');
  for(const segments of [['playback',image],['playback','..',name],['playback','../'+name],['playback','music',name]]){
    expect((await serve({},false,segments)).status).toBe(404);
  }
});

it('preserves the whole MP3 across a short initial audio response, resumption and downloads',async()=>{
  const source=Buffer.concat([tagged(),Buffer.alloc(512*1024,0x31)]);
  const full=source.subarray(17037);
  const client={'Sec-Fetch-Dest':'audio','User-Agent':'Mozilla/5.0 Chrome/130.0.0.0','Range':'bytes=0-'};
  write(source);
  const first=await serve(client);
  const etag=first.headers.get('etag')!;
  expect(first.status).toBe(206);
  expect(first.headers.get('content-range')).toBe('bytes 0-196607/'+full.length);
  expect(first.headers.get('content-length')).toBe('196608');
  expect(first.headers.get('vary')).toBe('Sec-Fetch-Dest, User-Agent');
  const rest=await serve({...client,Range:'bytes=196608-'});
  expect(rest.headers.get('etag')).toBe(etag);
  expect(rest.headers.get('content-range')).toBe('bytes 196608-'+(full.length-1)+'/'+full.length);
  expect(Buffer.concat([await bytes(first),await bytes(rest)]).equals(full)).toBe(true);
  for(const headers of [
    {Range:'bytes=0-'},{...client,'Sec-Fetch-Dest':'empty'},{...client,'User-Agent':'Safari/605.1.15'},
    {...client,'If-Range':etag},{...client,Range:'bytes=0-'+(full.length-1)}
  ]){
    expect((await bytes(await serve(headers))).equals(full)).toBe(true);
  }
  expect((await serve(client,true)).headers.get('content-length')).toBe(String(full.length));
  expect((await bytes(await serve(client,false,[name]))).equals(source)).toBe(true);
  write(tagged());
  expect((await bytes(await serve(client))).equals(audio)).toBe(true);
});
