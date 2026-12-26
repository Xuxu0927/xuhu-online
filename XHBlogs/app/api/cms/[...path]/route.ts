import {revalidatePath} from 'next/cache';
import {invalidateContent} from '@/lib/invalidation';
import {proxyCms} from '@/lib/cms-proxy';
type Context={params:Promise<{path:string[]}>};
export const dynamic='force-dynamic';
async function handle(request:Request,context:Context){
 const segments=(await context.params).path,response=await proxyCms(request,segments);
 if(response.ok&&!['GET','HEAD'].includes(request.method))await invalidateContent(segments,request.url,response,revalidatePath);
 return response;
}
export {handle as GET,handle as POST,handle as PUT,handle as PATCH,handle as DELETE};
