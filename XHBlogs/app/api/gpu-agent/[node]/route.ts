type Context={params:Promise<{node:string}>};
export async function POST(request:Request,context:Context){
 const {node}=await context.params;
 if(!/^[a-f0-9]{32}$/.test(node))return Response.json({detail:'Not found'},{status:404});
 const chunks:Uint8Array[]=[];let size=0;
 if(request.body){const reader=request.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024){await reader.cancel();return Response.json({detail:'Too large'},{status:413});}chunks.push(value);}}
 const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
 try{
  const response=await fetch(new URL(`/api/gpu-agent/${node}`,process.env.CMS_INTERNAL_URL||'http://127.0.0.1:8000'),{method:'POST',headers:{'Content-Type':'application/json'},body,cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(60000)});
  return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return Response.json({detail:'GPU relay unavailable'},{status:503});}
}
