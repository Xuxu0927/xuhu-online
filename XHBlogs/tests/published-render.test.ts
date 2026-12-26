import {it,expect,vi} from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import matter from '../lib/frontmatter';
import {isOutline} from '../lib/posts';
import {articleMetadata,shareSummary} from '../lib/article-metadata';
import {renderPublished} from '../lib/published-render';
import {markdownRenderCache} from '../lib/render-cache';
import {invalidateContent} from '../lib/invalidation';
import {articlePayload} from '../lib/article-payload';

it('keeps manual flags, infers only heading-only outlines and does not invent summaries',()=>{
 const raw='# 第11章 差错控制编码\n\n## 线性分组码\n\n## 循环码\n\n---\n';
 expect(isOutline(raw)).toBe(true);
 expect(isOutline(raw+'\n$$\nx=1\n$$')).toBe(false);
 const {data}=matter('---\nfeatured: false\noutline: false\n---\n'+raw);
 expect(articlePayload({...data,type:'chapter',content:raw})).toMatchObject({outline:false});
 expect(articlePayload({...data,type:'post',content:raw})).toMatchObject({featured:false});
 expect(shareSummary(raw,'通信原理笔记 · 差错控制编码','第11章 差错控制编码')).toBe('线性分组码、循环码');
 expect(shareSummary(raw,'作者摘要','标题')).toBe('作者摘要');
});

it('serves identical headings from disk after memory eviction and isolates edited text',async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'published-'));
 try{
  const raw='# 标题\n\n## 测试\n\n$x^2$\n\n~~~txt\n3.14\n~~~';
  const [one,two]=await Promise.all([renderPublished(raw,'标题',folder),renderPublished(raw,'标题',folder)]);
  expect(one).toBe(two);
  expect(one).toContain('id="测试"');
  expect(one).toContain('katex');
  expect(one).not.toContain('<h1');
  expect(fs.readdirSync(folder)).toHaveLength(1);
  markdownRenderCache.clear();
  expect(await renderPublished(raw,'标题',folder)).toBe(one);
  expect(await renderPublished(raw+'\n\n更新','标题',folder)).toContain('更新');
  expect(await renderPublished(raw,'新标题',folder)).toContain('<h1');
  expect(fs.readdirSync(folder)).toHaveLength(3);
 }finally{markdownRenderCache.clear();fs.rmSync(folder,{recursive:true,force:true});}
});

it('warms only successful publications and hides metadata after hiding or deleting',async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'article-meta-'));
 vi.stubEnv('CONTENT_ROOT',folder);
 const refresh=vi.fn();
 try{
  const results=[{success:true,id:'one',type:'post'},{success:false,id:'two',type:'post'}];
  const jobs=await invalidateContent(['operations'],'http://localhost/',Response.json({results}),refresh);
  expect(jobs).toEqual([results[0]]);
  fs.mkdirSync(path.join(folder,'posts'));
  const file=path.join(folder,'posts','one.md');
  fs.writeFileSync(file,'---\ntitle: 正文\ncover: /cover.webp\ndescription: 原创\n---\n正文');
  expect(articleMetadata('one').alternates?.canonical).toMatch(/\/posts\/one$/);
  expect(articleMetadata('one').openGraph?.images).toEqual([expect.stringMatching(/\/cover\.webp$/)]);
  fs.writeFileSync(file,'---\ntitle: 正文\nhidden: true\n---\n正文');
  expect(articleMetadata('one').openGraph).toBeUndefined();
  fs.unlinkSync(file);
  expect(articleMetadata('one').openGraph).toBeUndefined();
 }finally{vi.unstubAllEnvs();fs.rmSync(folder,{recursive:true,force:true});}
});
