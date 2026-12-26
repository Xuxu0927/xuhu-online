export type LyricLine={time:number;text:string};
export function parseLyrics(raw:string):LyricLine[]{
 if(!raw||raw.length>100000)return [];
 const offset=Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
 const result:LyricLine[]=[],plain:LyricLine[]=[];
 for(const line of raw.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const matches=[...line.matchAll(/\[(\d{1,}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
  if(/^\s*\[(ar|ti|al|by|offset|length|re|ve):[^\]]*\]\s*$/i.test(line))continue;
  const rawText=(matches.length?line.replace(/\[\d{1,}:\d{2}(?:[.:]\d{1,3})?\]/g,''):line).trim();
  const text=/[a-z]/i.test(rawText)?rawText.replace(/(?<!\.)\.$/,'').trimEnd():rawText;
  if(!text)continue;
  if(!matches.length){plain.push({time:-1,text});continue;}
  for(const match of matches){if(Number(match[2])>=60)continue;result.push({time:Math.max(0,Number(match[1])*60+Number(match[2])+Number('0.'+(match[3]||'0'))+offset),text});}
 }
 return result.length?result.sort((a,b)=>a.time-b.time):plain;
}
export function activeLyricIndex(lines:LyricLine[],time:number):number{
 let index=-1;for(let i=0;i<lines.length;i++){if(lines[i].time>=0&&lines[i].time<=time)index=i;}return index;
}
