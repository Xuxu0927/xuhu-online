import {searchPublic} from '@/lib/public-search';
export const dynamic='force-dynamic';
export function GET(request:Request){
 const q=new URL(request.url).searchParams.get('q')||'';
 return Response.json(searchPublic(q),{headers:{'Cache-Control':'private, no-store'}});
}
