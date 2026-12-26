import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {getContentRoot} from '@/lib/content';
const mediaTypes:Record<string,string>={jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',flac:'audio/flac'};
type Context={params:Promise<{path:string[]}>};

async function serve(request:Request,context:Context,head=false){
 const requested=(await context.params).path;
 const segments=requested.length===3&&['articles','about','chapters'].includes(requested[0])&&/^[\p{L}\p{N}_-]{1,120}$/u.test(requested[1])?[requested[2]]:requested;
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
  const size=stat.size;
  const headers=new Headers({'Content-Type':mediaTypes[path.extname(segments[0]).slice(1)],'X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=86400','Accept-Ranges':'bytes','Vary':'Range'});
  let start=0,end=size-1,status=200;
  const range=request.headers.get('range');
  if(range){
   const match=/^bytes=(\d*)-(\d*)$/.exec(range);
   const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`,'Cache-Control':'no-store','Accept-Ranges':'bytes'}});
   if(!match||(!match[1]&&!match[2])||size===0)return invalid();
   if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return invalid();start=Math.max(0,size-suffix);}
   else{start=Number(match[1]);end=match[2]?Number(match[2]):size-1;}
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return invalid();
   end=Math.min(end,size-1);status=206;headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  const length=Math.max(0,end-start+1);headers.set('Content-Length',String(length));
  if(head)return new Response(null,{status,headers});
  if(length===0)return new Response(null,{status,headers});
  const stream=fs.createReadStream(file,{fd:descriptor,autoClose:true,start,end});
  descriptor=undefined;
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>,{status,headers});
 }catch{return missing();}
 finally{if(descriptor!==undefined)fs.closeSync(descriptor);}
}

export async function GET(request:Request,context:Context){return serve(request,context);}
export async function HEAD(request:Request,context:Context){return serve(request,context,true);}
