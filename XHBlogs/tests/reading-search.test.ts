import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {prepareMarkdown} from '../lib/prepare-markdown';
import {renderMarkdown} from '../lib/markdown';
import {buildSearchSections,searchExcerpt} from '../lib/search-sections';
import {searchPublic} from '../lib/public-search';
import {shelf,updateShelf,resetReading} from '../lib/reading';

it('preserves decimals, indentation and blank lines inside technical blocks',async()=>{
 const lines='3.14\n  1.原样保留\n\n\n  0.25x';
 const fences=['~~~','\x60\x60\x60','\x60\x60\x60\x60'];
 for(const fence of fences){
  const code=fence+'txt\n'+lines+'\n'+fence;
  const math='$$\n0.25x+3.14\n$$';
  const output=prepareMarkdown('# 正文\n\n1.第一步\n\n\n正文\n\n'+code+'\n\n'+math,'正文');
  expect(output).toContain('1. 第一步\n\n<br/>\n\n正文');
  expect(output).toContain(code);
  expect(output).toContain(math);
  expect(output).not.toContain('# 正文');
  expect(await renderMarkdown(output)).toContain(lines+'\n</code>');
 }
 const raw='    3.14\n    1.代码\n\n    0.25x\n\n3.14\n\n$$\n0.25x\n\n\n1.数学\n$$';
 expect(prepareMarkdown(raw,'')).toBe(raw);
});

it('uses rendered heading IDs and keeps formulas searchable but out of snippets',async()=>{
 const md='## 定义\n\n### **各态历经性**\n\n定义\n\n$$\n\\frac{a}{b}\n$$\n\n各态历经性的含义是**任意一次实现**都经历所有可能状态。\n\n### 各态历经性\n\n复习';
 const items=buildSearchSections(md);
 const rendered=await renderMarkdown(md);
 const matches=items.filter(x=>x.title==='各态历经性');
 expect(matches.map(x=>x.id)).toEqual(['各态历经性','各态历经性-1']);
 for(const section of matches)expect(rendered).toContain('id="'+section.id+'"');
 expect(matches[0].terms).toContain('\\frac');
 expect(searchExcerpt(matches[0].text,'各态历经性')).toBe('各态历经性的含义是任意一次实现都经历所有可能状态。');
});

it('scopes search to current membership and invalidates edits and hidden chapters',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'xh-reading-search-'));
 vi.stubEnv('CONTENT_ROOT',root);
 try{
  const chapters=path.join(root,'chapters');
  fs.mkdirSync(chapters);
  fs.writeFileSync(path.join(root,'series.json'),JSON.stringify([{id:'course',title:'通信原理',articleIds:['chapter']}]));
  const file=path.join(chapters,'chapter.md');
  const write=(body:string,hidden=false)=>fs.writeFileSync(file,'---\ntitle: 第03章 随机过程\nseriesId: course\nhidden: '+hidden+'\n---\n### '+body+'\n\n正文');
  write('各态历经性');
  expect(searchPublic('各态历经性','another')).toHaveLength(0);
  const href='/series/course/chapter#'+encodeURIComponent('各态历经性');
  expect(searchPublic('各态历经性','course')[0]?.href).toBe(href);
  expect(searchPublic('各态历经性')[0]?.href).toBe(href);
  write('平稳随机过程');
  expect(searchPublic('各态历经性','course')).toHaveLength(0);
  expect(searchPublic('平稳随机过程','course')).toHaveLength(1);
  write('平稳随机过程',true);
  expect(searchPublic('平稳随机过程','course')).toHaveLength(0);
 }finally{
  vi.unstubAllEnvs();
  fs.rmSync(root,{recursive:true,force:true});
 }
});

it('resets one chapter without removing its bookmark',()=>{
 let storage='';
 vi.stubGlobal('localStorage',{getItem:()=>storage,setItem:(_:string,value:string)=>{storage=value;}});
 try{
  const key='/series/test/three';
  updateShelf(key,'第三章',{saved:true,done:true,sectionId:'标题',paragraph:2,progress:1,position:967});
  expect(resetReading(key,'第三章')).toBe(true);
  expect(shelf()[key]).toMatchObject({saved:true,done:false,progress:0,position:0});
  expect(shelf()[key].sectionId).toBeUndefined();
 }finally{vi.unstubAllGlobals();}
});
