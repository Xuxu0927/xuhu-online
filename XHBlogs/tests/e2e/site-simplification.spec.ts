import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const fixture=path.resolve('../.backups/e2e/content/posts/toc-check.md');
test.beforeAll(()=>{
 if(process.env.E2E_BASE_URL&&!process.env.E2E_BASE_URL.includes('localhost'))throw new Error('Isolated local tests only');
 fs.mkdirSync(path.dirname(fixture),{recursive:true});
 const filler='\n\n'+('正文内容，用来检查目录跳转的位置。\n\n').repeat(15);
 fs.writeFileSync(fixture,'---\ntitle: TOC check\ndate: 2026-10-12\n---\n'+['# **一级**','## [二级](https://example.com)','### 三级 $x^2$','#### 四级','##### 五级','###### 六级','## 二级','# Article content','# App mount root'].map(heading=>heading+filler).join('\n')+'\n```md\n# 代码不是标题\n```'+filler);
});
test.afterAll(()=>fs.rmSync(fixture,{force:true}));

test('navigation is ordered and retired pages are unavailable',async({page})=>{
 await page.goto('/posts');
 await expect(page.locator('header nav a')).toHaveText(['首页','文章','说说','项目','音乐','照片墙','友链','关于','归档']);
 await expect(page.getByRole('heading',{name:'文章',exact:true})).toBeVisible();
 for(const route of ['/tree','/chatter']){const response=await page.goto(route);expect(response?.status()).toBe(404);}
});

test('TOC shows only two clearly separated levels with unique working targets',async({page},info)=>{
 await page.goto('/posts/toc-check',{waitUntil:'domcontentloaded'});
 const toc=page.getByRole('navigation',{name:'文章目录'});
 const links=toc.getByRole('link');
 await expect(links).toHaveCount(5);
 await expect(links).toHaveText(['一级','二级','二级','Article content','App mount root']);
 const first=toc.locator('.toc-entry[data-level="1"]').first(),second=toc.locator('.toc-entry[data-level="2"]').first();
 await expect(first.locator('a')).toHaveCSS('font-weight','700');
 await expect(second).toHaveCSS('margin-left','16px');
 await expect(second.locator('a')).toHaveCSS('font-weight','600');
 await expect(page.locator('#article-content h3')).toHaveCount(1);
 const targets=await links.evaluateAll(nodes=>nodes.map(node=>decodeURIComponent((node as HTMLAnchorElement).hash.slice(1))));
 expect(new Set(targets).size).toBe(5);
 for(let i=0;i<targets.length;i++){
  await links.nth(i).click();
  await expect.poll(()=>page.evaluate(id=>Math.round(document.getElementById(id)!.getBoundingClientRect().top),targets[i])).toBeGreaterThanOrEqual(90);
  await expect.poll(()=>page.evaluate(id=>Math.round(document.getElementById(id)!.getBoundingClientRect().top),targets[i])).toBeLessThanOrEqual(110);
 }
 await page.evaluate(()=>document.querySelector('#article-content h3')!.scrollIntoView({block:'start'}));
 await expect(links.nth(1)).toHaveAttribute('aria-current','location');
 await page.screenshot({path:info.outputPath('toc-two-levels.png'),animations:'disabled'});
});

test('background changes after thirty minutes',async({page})=>{
 await page.clock.install();await page.goto('/');
 const active=()=>page.locator('img[sizes="100vw"][style="opacity: 1;"]');
 await expect(active()).toHaveAttribute('src','/images/site/lake.webp');
 await page.clock.fastForward(29*60*1000);
 await expect(page.locator('img[src="/images/site/mountains.webp"][sizes="100vw"]')).toHaveCount(1);
 await page.waitForFunction(()=>Array.from(document.querySelectorAll<HTMLImageElement>('img[sizes="100vw"]')).every(image=>image.complete));
 await expect(active()).toHaveAttribute('src','/images/site/lake.webp');
 await page.clock.fastForward(60*1000);
 await expect(active()).toHaveAttribute('src','/images/site/mountains.webp');
});
