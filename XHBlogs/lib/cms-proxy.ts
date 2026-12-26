import {isIP} from 'node:net';
const allowed=/^(insights|revisions(?:\/[a-f0-9]{32})?|gpu(?:\/nodes|\/jobs(?:\/[a-f0-9]{32}\/(?:stop|artifact\/(?:report|results)))?)?|auth\/(login|logout|session|password|totp\/(?:enroll|confirm|disable))|config|series-membership|collections\/(albums|friends|projects|series)|chapters(?:\/[\p{L}\p{N}_-]+)?|articles(?:\/[\p{L}\p{N}_-]+)?|drafts(?:\/[\p{L}\p{N}_-]+)?|moments(?:\/[\p{L}\p{N}_-]+)?|operations|uploads(?:\/(audio|scenery))?|media(?:\/actions|\/[a-f0-9]{32}(?:\/preview)?)?)$/u;
const MAX_REQUEST_BYTES=32*1024*1024;
export async function proxyCms(request:Request,segments:string[]):Promise<Response>{
 const route=segments.join('/');
 if(!allowed.test(route))return Response.json({detail:'Unknown management route'},{status:404});
 const length=Number(request.headers.get('content-length')||0);
 if(!Number.isSafeInteger(length)||length<0)return Response.json({detail:'Invalid length'},{status:400});
 if(length>MAX_REQUEST_BYTES)return Response.json({detail:'Request too large'},{status:413});
 const headers=new Headers();
 for(const key of ['cookie','content-type','origin']){const value=request.headers.get(key);if(value)headers.set(key,value);}
 const realIp=request.headers.get('x-real-ip');if(realIp&&isIP(realIp))headers.set('x-real-ip',realIp);
 const source=new URL(request.url);
 const target=new URL(`/api/${route}${source.search}`,process.env.CMS_INTERNAL_URL||'http://127.0.0.1:8000');
 try{
  let body:Uint8Array|undefined;
  if(!['GET','HEAD'].includes(request.method)&&request.body){
   const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
    if(size>MAX_REQUEST_BYTES){await reader.cancel();return Response.json({detail:'Request too large'},{status:413});}chunks.push(value);}
   body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
  }
  const response=await fetch(target,{method:request.method,headers,body:body as BodyInit|undefined,signal:AbortSignal.timeout(route==='uploads/scenery'?180000:60000),cache:'no-store',redirect:'manual'});
  const resultHeaders=new Headers({'Content-Type':response.headers.get('content-type')||'application/json','Cache-Control':'no-store'});
  for(const key of ['content-disposition','content-security-policy','x-content-type-options']){const value=response.headers.get(key);if(value)resultHeaders.set(key,value);}
  for(const cookie of response.headers.getSetCookie())resultHeaders.append('Set-Cookie',cookie);
  return new Response(response.body,{status:response.status,headers:resultHeaders});
 }catch{return Response.json({detail:'Content service unavailable'},{status:503});}
}
