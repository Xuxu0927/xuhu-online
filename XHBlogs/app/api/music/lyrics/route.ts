import {NextRequest,NextResponse} from 'next/server';
import {readPublicConfig} from '@/lib/content';
import {cloudLyrics} from '../cloud';

export async function GET(request:NextRequest){
 const params=request.nextUrl.searchParams;
 const track=params.get('track'),cloud=params.get('cloud');
 const fail=(status:number)=>NextResponse.json({error:'Lyrics unavailable'},{status,headers:{'Cache-Control':'no-store'}});
 if(track&&cloud)return fail(400);
 if(track&&track.length<=128){
   const {uploadedMusic}=readPublicConfig();
   const song=Array.isArray(uploadedMusic)&&uploadedMusic.find(item=>item?.id===track);
   if(!song)return fail(404);
   return NextResponse.json({lrc:typeof song.lyric==='string'?song.lyric:''},{headers:{'Cache-Control':'public, max-age=60, must-revalidate'}});
 }
 if(!cloud||!/^\d{1,20}$/.test(cloud||''))return fail(400);
 try{
   const lrc=await cloudLyrics.get(cloud);
   return NextResponse.json({lrc},{headers:{'Cache-Control':'public, max-age=300'}});
 }catch{return fail(502);}
}
