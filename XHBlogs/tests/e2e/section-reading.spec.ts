import {expect,test} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const slug='section-navigation-e2e',route='/posts/'+slug;
const root=path.resolve(process.env.E2E_CONTENT_ROOT||'../.backups/e2e/content');
const fixture=path.join(root,'posts',slug+'.md');
const code='3.14\n  0.25x\n\n\n1.原样保留';
let created=false;
test.beforeAll(()=>{
 if(process.env.E2E_BASE_URL&&!['localhost','127.0.0.1'].includes(new URL(process.env.E2E_BASE_URL).hostname))throw Error('Local fixtures only');
 fs.mkdirSync(path.dirname(fixture),{recursive:true});
 fs.writeFileSync(fixture,[
  '---\ntitle: 小节定位示例\ndate: 2026-12-26\n---\n',
  '## 测试标题','~~~txt\n'+code+'\n~~~', '\x60\x60\x60txt\n'+code+'\n\x60\x60\x60',
  ('测试上方正文。\n\n').repeat(24),
  '### 测试小节定位乙','中间段落。', '恢复进度目标段落。', ('测试下方正文。\n\n').repeat(24)
 ].join('\n\n'),{flag:'wx'});
 created=true;
});
test.afterAll(()=>{if(created)fs.unlinkSync(fixture);});

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  sessionStorage.setItem('hasSeenSplash','true');
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async (s:string)=>sessionStorage.setItem('clipboard',s)},configurable:true});
 });
});

test('a narrow-screen full-text result overrides old progress, including a level-three link',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/posts');
 await page.evaluate(route=>localStorage.setItem('xh-reading-v1',JSON.stringify({[route]:{title:'小节定位示例',position:1,progress:.05,sectionId:'测试标题',paragraph:0}})),route);
 await page.getByRole('button',{name:'搜索全站',exact:true}).click();
 const search=page.getByRole('dialog',{name:'全站搜索'});
 await search.getByRole('searchbox').fill('测试小节定位乙');
 await search.getByRole('link').filter({hasText:'小节定位示例'}).first().click();
 const heading=page.locator('#article-content h3');
 await expect(heading).toBeVisible();
 await expect.poll(()=>heading.evaluate(el=>Math.abs(el.getBoundingClientRect().top-100))).toBeLessThan(20);
 await heading.getByRole('button',{name:'复制小节链接'}).click();
 expect(await page.evaluate(()=>decodeURIComponent(sessionStorage.getItem('clipboard')||''))).toContain(route+'#测试小节定位乙');
});

test('copies both code fence styles exactly and preserves two-level navigation in focused reading',async({page})=>{
 await page.setViewportSize({width:1320,height:840});
 await page.goto(route);
 await expect(page.getByRole('button',{name:'复制代码'})).toHaveCount(2);
 for(const button of await page.getByRole('button',{name:'复制代码'}).all()){
  await button.click();
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('clipboard'))).toBe(code+'\n');
  await page.evaluate(()=>sessionStorage.removeItem('clipboard'));
 }
 await page.getByRole('button',{name:'打开阅读工具'}).click();
 await page.getByRole('button',{name:'阅读模式',exact:true}).click();
 await page.getByRole('button',{name:'关闭阅读工具'}).click();
 await page.getByRole('button',{name:'打开文章目录'}).click();
 const dialog=page.getByRole('dialog',{name:'章节目录'});
 await expect(dialog.getByRole('link')).toHaveText(['测试标题']);
 await page.keyboard.press('Escape');
 await expect(dialog).not.toBeVisible();
 await expect(page.getByRole('button',{name:'打开文章目录'})).toBeVisible();
});

test('restores an anchored paragraph at a different viewport width',async({page})=>{
 await page.goto('/posts');
 await page.evaluate(route=>localStorage.setItem('xh-reading-v1',JSON.stringify({[route]:{
   title:'小节定位示例',position:3,progress:.22,sectionId:'测试小节定位乙',paragraph:2,fraction:0
 }})),route);
 await page.setViewportSize({width:390,height:844});
 await page.goto(route);
 const line=page.locator('#article-content p').filter({hasText:'恢复进度目标段落'});
 await expect(line).toBeVisible();
 await expect.poll(()=>line.evaluate(el=>Math.abs(el.getBoundingClientRect().top-110))).toBeLessThan(24);
});
