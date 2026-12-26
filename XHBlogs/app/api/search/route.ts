import {searchPublic} from '@/lib/public-search';
export const dynamic='force-dynamic';
export function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const q=params.get('q')||'',series=params.get('series')??undefined;
 return Response.json(searchPublic(q,series),{headers:{'Cache-Control':'private, no-store'}});
}
