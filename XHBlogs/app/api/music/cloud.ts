import {createMusicCache} from '@/lib/music-cache';

const headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36',Referer:'https://music.163.com/'};
async function read(url:string){
 const response=await fetch(url,{headers,signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('unavailable');
 return response.json();
}

type SongResult={id:string;name?:string;artist?:string;author?:string;cover?:string;pic?:string;url?:string;error?:string};
export const musicCache=createMusicCache<SongResult>(async id=>{
 try{
   const detail=await read(`https://music.163.com/api/song/detail/?id=${id}&ids=[${id}]`);
   const song=detail.songs?.[0];
   if(!song)return {id,error:'not_found'};
   const artist=song.artists?.[0]?.name||'未知歌手',cover=song.album?.picUrl||'';
   return {id,name:song.name||'未知歌曲',artist,author:artist,cover,pic:cover,url:`https://music.163.com/song/media/outer/url?id=${id}.mp3`};
 }catch{return {id,error:'unavailable'};}
},{isError:value=>Boolean(value.error)});

export const cloudLyrics=createMusicCache<string>(async id=>{
 const data=await read(`https://music.163.com/api/song/lyric?id=${id}&lv=-1&kv=-1&tv=-1`);
 const text=data.lrc?.lyric;
 return typeof text==='string'&&text.length<=100000?text:'';
},{maxEntries:48,isError:()=>false});
