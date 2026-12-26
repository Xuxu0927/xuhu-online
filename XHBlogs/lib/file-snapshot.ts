import fs from 'node:fs';
import path from 'node:path';
type Entry={stamp:string;text:string;bytes:number;json?:unknown};
const snapshots=new Map<string,Entry>();let bytes=0;
const LIMIT=8*1024*1024,ENTRIES=128;
export function clearFileSnapshots(){snapshots.clear();bytes=0;}
function snapshot(file:string):Entry{
 const key=path.resolve(file),stat=fs.statSync(key,{bigint:true});
 if(!stat.isFile())throw Error('Expected a content file');
 const stamp=`${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
 const existing=snapshots.get(key);
 if(existing?.stamp===stamp){snapshots.delete(key);snapshots.set(key,existing);return existing;}
 if(existing){bytes-=existing.bytes;snapshots.delete(key);}
 const text=fs.readFileSync(key,'utf8'),entry={stamp,text,bytes:text.length*2};
 if(entry.bytes<=LIMIT){snapshots.set(key,entry);bytes+=entry.bytes;while(snapshots.size>ENTRIES||bytes>LIMIT){const oldest=snapshots.keys().next().value!;bytes-=snapshots.get(oldest)!.bytes;snapshots.delete(oldest);}}
 return entry;
}
export function readTextSnapshot(file:string){return snapshot(file).text;}
export function readJsonSnapshot(file:string):unknown{const entry=snapshot(file);if(entry.json===undefined)entry.json=JSON.parse(entry.text);return structuredClone(entry.json);}
