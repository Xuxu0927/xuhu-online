import {NextRequest,NextResponse} from 'next/server';
import {musicCache,cloudLyrics} from './cloud';

export async function GET(request:NextRequest){
 const params=request.nextUrl.searchParams;
 const ids=params.get('ids');
 if(!ids)return NextResponse.json({error:'Missing ids parameter'},{status:400});
 const songIds=ids.split(',').map(id=>id.trim()).filter(Boolean);
 if(!songIds.length||songIds.length>20||songIds.some(id=>!/^\d{1,20}$/.test(id)))return NextResponse.json({error:'Invalid song ids'},{status:400});
 const metadataOnly=params.get('metadata')==='1';
 const results=await Promise.all(songIds.map(async id=>{
   const song=await musicCache.get(id).catch(()=>({id,error:'unavailable'}));
   // Keep the combined response for older clients while the player loads just metadata.
   if(metadataOnly||song.error)return song;
   return {...song,lrc:await cloudLyrics.get(id).catch(()=>'')};
 }));
 const failed=results.some(song=>song.error);
 return NextResponse.json(results,{headers:{'Cache-Control':failed?'no-store':'public, max-age=60, s-maxage=300'}});
}

