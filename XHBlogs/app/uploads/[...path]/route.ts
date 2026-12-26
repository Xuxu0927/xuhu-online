import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {getContentRoot} from '@/lib/content';
import {mp3PlaybackOffset} from '@/lib/mp3-playback';
const mediaTypes:Record<string,string>={jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',flac:'audio/flac'};
const initialAudioBytes=192*1024;
type Context={params:Promise<{path:string[]}>};

async function serve(request:Request,context:Context,head=false){
 const requested=(await context.params).path;
 const playback=requested.length===2&&requested[0]==='playback'&&/^[a-f0-9]{32}\.mp3$/.test(requested[1]);
 const classified=requested.length===3&&['articles','about','chapters'].includes(requested[0])&&/^[\p{L}\p{N}_-]{1,120}$/u.test(requested[1]);
 const segments=playback?[requested[1]]:classified?[requested[2]]:requested;
 const missing=()=>new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
 if(segments.length!==1||!/^([a-f0-9]{32}\.(jpg|png|webp|gif|mp3|wav|ogg|m4a|flac)|[a-f0-9]{32}-r\d+(?:-(?:640|960))?\.webp|scenery-[a-f0-9]{32}(?:-640|-960)?\.webp)$/.test(segments[0]))return missing();
 let descriptor:number|undefined;
 try{
  const contentRoot=fs.realpathSync(getContentRoot());
  const uploadsRoot=fs.realpathSync(path.join(contentRoot,'uploads'));
  const file=fs.realpathSync(path.join(uploadsRoot,segments[0]));
  if(!uploadsRoot.startsWith(contentRoot+path.sep)||!file.startsWith(uploadsRoot+path.sep))return missing();
  descriptor=fs.openSync(file,'r');
  const stat=fs.fstatSync(descriptor);
  if(!stat.isFile())return missing();
  // All client offsets (including suffix ranges and 416) refer to the
  // playback representation. Translate only when reading the descriptor.
  const offset=playback?mp3PlaybackOffset(descriptor,stat.size):0;
  const size=stat.size-offset;
  const headers=new Headers({'Content-Type':mediaTypes[path.extname(segments[0]).slice(1)],'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400','Accept-Ranges':'bytes','Vary':'Range'});
  let start=0,end=size-1,status=200;
  let range=request.headers.get('range');
  if(playback){
   // Upload names are immutable. Allow a browser to combine successive
   // partial responses of this representation, never of the original MP3.
   const etag='"play-v1-'+segments[0]+'-'+stat.mtimeMs+'-'+offset+'-'+size+'"';
   headers.set('Vary','Sec-Fetch-Dest, User-Agent');
   headers.set('ETag',etag);
   headers.set('X-Accel-Buffering','no');
   const validator=request.headers.get('if-range');
   if(validator&&validator!==etag)range=null;
  }
  if(range){
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);
   const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`,'Cache-Control':'no-store','Accept-Ranges':'bytes'}});
   if(!match||(!match[1]&&!match[2])||size===0)return invalid();
   if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return invalid();start=Math.max(0,size-suffix);}
   else{start=Number(match[1]);end=match[2]?Number(match[2]):size-1;}
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return invalid();
   // A bounded first response lets Chromium start decoding without waiting
   // for a long transfer. Its next Range continues at the first missing byte.
   // Never split explicit intervals, downloads, resumption or other clients.
   if(playback && offset>0 && !head && range==='bytes=0-' && !request.headers.has('if-range')
     && request.headers.get('sec-fetch-dest')==='audio'
     && /\bChrome\/\d+/.test(request.headers.get('user-agent')||'')){
    end=Math.min(end,initialAudioBytes-1);
   }
   end=Math.min(end,size-1);status=206;headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  const length=Math.max(0,end-start+1);headers.set('Content-Length',String(length));
  if(head)return new Response(null,{status,headers});
  if(length===0)return new Response(null,{status,headers});
  const stream=fs.createReadStream(file,{fd:descriptor,autoClose:true,start:start+offset,end:end+offset});
  descriptor=undefined;
  // The default Web Streams strategy counts chunks, not bytes. Bound
  // read-ahead even if the client pauses or the connection is slow.
  const body=Readable.toWeb(stream,{strategy:{highWaterMark:128*1024,size:(chunk:Uint8Array)=>chunk.byteLength}});
  return new Response(body as ReadableStream<Uint8Array>,{status,headers});
 }catch{return missing();}
 finally{if(descriptor!==undefined)fs.closeSync(descriptor);}
}

export async function GET(request:Request,context:Context){return serve(request,context);}
export async function HEAD(request:Request,context:Context){return serve(request,context,true);}
