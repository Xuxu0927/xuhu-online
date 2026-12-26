import {after} from 'next/server';
import {revalidatePath} from 'next/cache';
import {invalidateContent} from '@/lib/invalidation';
import {proxyCms} from '@/lib/cms-proxy';
type Context={params:Promise<{path:string[]}>};
export const dynamic='force-dynamic';
async function handle(request:Request,context:Context){
 const segments=(await context.params).path,response=await proxyCms(request,segments);
 if(response.ok&&!['GET','HEAD'].includes(request.method)){
  const published=await invalidateContent(segments,request.url,response,revalidatePath);
  if(published.length)after(async()=>{
   const {warmPublished}=await import('@/lib/warm-published');
   await warmPublished(published);
  });
 }
 return response;
}
export {handle as GET,handle as POST,handle as PUT,handle as PATCH,handle as DELETE};
