import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const route='/posts/'+(process.env.READING_E2E_POST||'reading-controls-test');
const fixture=path.resolve('../.backups/e2e/content/posts/reading-controls-test.md');
test.beforeAll(()=>{if(process.env.READING_E2E_POST)return;if(process.env.E2E_BASE_URL&&!/localhost|127\.0\.0\.1/.test(process.env.E2E_BASE_URL))throw Error('Isolated local tests only');fs.mkdirSync(path.dirname(fixture),{recursive:true});fs.writeFileSync(fixture,'---\ntitle: Reading controls test\ndate: 2026-10-12\n---\n# 阅读标题\n\n正文 `inline code` and $x^2$.\n\n```js\n// 中文代码注释\nconst value = 1;\n```\n\n'+('阅读正文。\n\n').repeat(40));});
test.afterAll(()=>{if(!process.env.READING_E2E_POST)fs.rmSync(fixture,{force:true});});
async function hideDevIndicator(page:import('@playwright/test').Page){await page.addStyleTag({content:'nextjs-portal { display:none!important; }'});}
test('reading scale persists within limits and leaves code, math and navigation unchanged',async({page})=>{
 await page.goto(route);await hideDevIndicator(page);
 const typography=()=>page.locator('#article-content :is(pre code,p > code,.katex),header nav').evaluateAll(elements=>elements.map(el=>({size:getComputedStyle(el).fontSize,font:getComputedStyle(el).fontFamily})));
 const before=await typography();await page.getByRole('button',{name:'打开阅读工具'}).click();
 for(let i=0;i<5;i++)await page.getByRole('button',{name:'放大正文字号'}).click();
 await expect(page.locator('output')).toHaveText('125%');await expect(page.getByRole('button',{name:'放大正文字号'})).toBeDisabled();
 await expect(page.locator('#article-content p').first()).toHaveCSS('font-size','22.5px');expect(await typography()).toEqual(before);
 await page.reload();await hideDevIndicator(page);await page.getByRole('button',{name:'打开阅读工具'}).click();await expect(page.locator('output')).toHaveText('125%');
 await page.getByRole('button',{name:'恢复正文字号'}).click();for(let i=0;i<2;i++)await page.getByRole('button',{name:'缩小正文字号'}).click();await expect(page.locator('output')).toHaveText('90%');await expect(page.getByRole('button',{name:'缩小正文字号'})).toBeDisabled();expect(await typography()).toEqual(before);
});
test('reading mode has visible exit, retains navigation and resets on route change',async({page})=>{
 await page.goto(route);await hideDevIndicator(page);await page.getByRole('button',{name:'打开阅读工具'}).click();await page.getByRole('button',{name:'阅读模式',exact:true}).click();await expect(page.locator('main > aside')).toBeHidden();
 await page.getByRole('button',{name:'关闭阅读工具'}).click();await page.getByRole('button',{name:'退出阅读模式',exact:true}).click();await expect(page.locator('main > aside')).toBeVisible();
 await page.getByRole('button',{name:'打开阅读工具'}).click();await page.getByRole('button',{name:'阅读模式',exact:true}).click();await page.getByRole('link',{name:'文章',exact:true}).click();await page.waitForURL('**/posts');await expect(page.locator('html')).not.toHaveAttribute('data-article-reading');
 await page.getByRole('button',{name:'打开阅读工具'}).click();await expect(page.getByRole('button',{name:'阅读模式',exact:false})).toBeDisabled();
});
test('mobile theme button shares theme state and reading text fits the viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto(route);await hideDevIndicator(page);await page.getByRole('button',{name:'切换到浅色主题'}).click();await expect(page.locator('html')).not.toHaveClass(/dark/);await page.getByRole('button',{name:'切换到深色主题'}).click();await expect(page.locator('html')).toHaveClass(/dark/);
 await page.getByRole('button',{name:'打开阅读工具'}).click();await page.getByRole('button',{name:'阅读模式',exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.keyboard.press('Escape');await expect(page.locator('html')).not.toHaveAttribute('data-article-reading');
});
