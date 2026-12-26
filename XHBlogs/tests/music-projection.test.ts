import {expect,it,vi} from 'vitest';
import {NextRequest} from 'next/server';
import {readPublicConfig,siteData} from '../lib/content';
import {GET} from '../app/api/music/lyrics/route';

const tracks=vi.hoisted(()=>[{id:'abc',title:'Song',artist:'A',cover:'',url:'/uploads/test.mp3',lyric:'[00:01]示例'}]);
vi.mock('../lib/file-snapshot',()=>({readJsonSnapshot:()=>({uploadedMusic:tracks})}));
vi.mock('node:fs',async importOriginal=>{
 const fs=await importOriginal<typeof import('node:fs')>();
 return {...fs,default:{...fs,existsSync:()=>true}};
});
it('keeps lyrics available to the editor and only sends a content revision to the layout',async()=>{
 const metadata=siteData().config.uploadedMusic[0];
 expect(metadata.lyricVersion).toHaveLength(16);
 expect(metadata).not.toHaveProperty('lyric');
 expect(readPublicConfig().uploadedMusic[0].lyric).toBe(tracks[0].lyric);
 const response=await GET(new NextRequest('https://local/api/music/lyrics?track=abc'));
 expect(await response.json()).toEqual({lrc:tracks[0].lyric});
 expect((await GET(new NextRequest('https://local/api/music/lyrics?track=missing'))).status).toBe(404);
});
