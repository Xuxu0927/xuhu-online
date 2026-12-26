import {readJsonSnapshot} from './file-snapshot';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import defaults from '../data/default-site.json';
import {isReadingSize,readingSizeKeys} from './reading-sizes';
import { albums as defaultAlbums } from '../data/albums';
import { friendsData as defaultFriends } from '../data/friends';
import { projectsData as defaultProjects } from '../data/projects';

export type UploadedMusicTrack = {id:string; title:string; artist:string; url:string; cover:string; lyric?:string};
export type PublicSiteConfig = Omit<typeof defaults,'uploadedMusic'> & {uploadedMusic:UploadedMusicTrack[]};
export function getContentRoot(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.CONTENT_ROOT || path.join(process.cwd(),'..','runtime','content'));
}
export function contentPath(category:string, identifier?:string):string {
  if(!['posts','chapters','moments','uploads','drafts'].includes(category)) throw new Error('Invalid category');
  if(identifier!==undefined && !/^[\p{L}\p{N}_-]{1,120}$/u.test(identifier)) throw new Error('Invalid content ID');
  const root=getContentRoot();
  const result=path.join(root,category,identifier?`${identifier}.md`:'');
  if(fs.existsSync(result) && !fs.realpathSync(result).startsWith(fs.realpathSync(root)+path.sep)) throw new Error('Content escapes root');
  return result;
}
export function readPublicConfig():PublicSiteConfig {
  const file=path.join(getContentRoot(),'site.json');
  const data=fs.existsSync(file)?readJsonSnapshot(file) as Record<string,unknown>:{};
  const config:PublicSiteConfig={...defaults};
  for(const key of Object.keys(defaults) as (keyof PublicSiteConfig)[]) {
    if(data[key]!==undefined) (config as Record<string,unknown>)[key]=data[key];
  }
  for(const key of readingSizeKeys) {
    if(!isReadingSize(config[key])) config[key]=defaults[key];
  }
  return config;
}
export const runtimeSiteConfig=new Proxy(defaults as PublicSiteConfig,{get(_target,key){return readPublicConfig()[key as keyof PublicSiteConfig];}});
export function readCollection<T>(name:'albums'|'friends'|'projects'|'series'):T[] {
  const file=path.join(getContentRoot(),`${name}.json`);
  const data=fs.existsSync(file)?readJsonSnapshot(file):{albums:defaultAlbums,friends:defaultFriends,projects:defaultProjects,series:[]}[name];
  if(!Array.isArray(data)) throw new Error('Invalid collection');
  return data as T[];
}
// Only the browser payload is projected. Editors still read complete tracks from the CMS.
export function siteData(){
  const config=readPublicConfig();
  const uploadedMusic=(Array.isArray(config.uploadedMusic)?config.uploadedMusic:[]).filter(Boolean)
    .map(({id,title,artist,cover,url,lyric})=>({
      id,title,artist,cover,url,
      lyricVersion:typeof lyric==='string'&&lyric?createHash('sha256').update(lyric).digest('hex').slice(0,16):'',
    }));
  return {config:{...config,uploadedMusic}};
}
