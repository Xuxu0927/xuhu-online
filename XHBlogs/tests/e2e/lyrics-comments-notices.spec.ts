import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('../.backups/e2e/content');
test.beforeAll(()=>{
 if(process.env.E2E_BASE_URL&&!/^http:\/\/localhost:1808[15]\/?$/.test(process.env.E2E_BASE_URL))throw new Error('Isolated local site required');
 fs.writeFileSync(path.join(root,'posts','comment-notice-check.md'),'---\ntitle: 时间和评论验证\ndate: 2026-10-13T04:15:01.442Z\n---\n# 一级标题\n\n## 二级标题\n\n内容\n');
 for(const id of ['comment-one','comment-two'])fs.writeFileSync(path.join(root,'moments',id+'.md'),'---\ndate: 2026-10-13\nimages: []\n---\n'+id);
});
test.afterAll(()=>{fs.rmSync(path.join(root,'posts','comment-notice-check.md'),{force:true});for(const id of ['comment-one','comment-two'])fs.rmSync(path.join(root,'moments',id+'.md'),{force:true});});
async function login(page:import('@playwright/test').Page){await page.goto('/admin');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.locator('.admin-navigation')).toBeVisible();}
test('article date, dark readable TOC and independent comment thread',async({page},info)=>{
 await page.route('https://giscus.app/**',route=>route.fulfill({contentType:'text/html',body:'<p>评论测试</p>'}));
 await page.goto('/posts/comment-notice-check');await expect(page.getByText('写作时间：2026-10-13 12:15')).toBeVisible();await expect(page.getByText('RECOMMENDED',{exact:true})).toHaveCount(0);
 const secondary=page.locator('.toc-entry[data-level="2"] .toc-link');await expect(secondary).toHaveCSS('font-weight','600');
 const frame=page.locator('iframe[title="评论 post/comment-notice-check"]');await expect(frame).toHaveAttribute('src',/term=post%2Fcomment-notice-check/);await expect(frame).toHaveAttribute('src',/repo=Xuxu0927%2Fxuhu-online/);
 expect((await page.request.get('/api/chat')).status()).toBe(404);await page.screenshot({path:info.outputPath('article-comments.png'),fullPage:true});
});
test('settings have no duplicated music or friends and notices appear at top then dismiss',async({page},info)=>{
 await login(page);const nav=page.getByRole('navigation',{name:'后台导航'});
 await nav.getByRole('button',{name:'网站设置',exact:true}).click();await expect(page.getByRole('region',{name:'网站设置配置'})).toBeVisible();await expect(page.getByText('猫咪助手',{exact:true})).toHaveCount(0);await expect(page.getByLabel('网易云歌曲 ID（每行一个）')).toHaveCount(0);await expect(page.getByLabel('友链申请格式')).toHaveCount(0);
 await nav.getByRole('button',{name:'友链',exact:true}).click();await page.getByText('友链申请设置',{exact:true}).click();await expect(page.getByLabel('友链申请格式')).toBeVisible();
 await nav.getByRole('button',{name:'文章',exact:true}).click();await page.getByRole('button',{name:'新建文章',exact:true}).click();await page.getByLabel('标题',{exact:true}).fill('顶部提示验证');await page.getByRole('button',{name:'发布文章',exact:true}).click();const notice=page.getByRole('status').filter({hasText:'发布成功'});await expect(notice).toBeVisible();
 await expect.poll(async()=>Math.round((await notice.boundingBox())!.y)).toBeLessThan(40);await page.screenshot({path:info.outputPath('top-notice.png'),fullPage:true});await expect(notice).toHaveCount(0,{timeout:6500});
});
test('each moment has its own discussion',async({page})=>{
 await page.route('https://giscus.app/**',route=>route.fulfill({contentType:'text/html',body:'<p>评论测试</p>'}));await page.goto('/moments');
 for(const id of ['comment-one','comment-two']){const card=page.locator(`[data-moment-id="${id}"]`);await card.getByRole('button',{name:'展开评论',exact:true}).click();await expect(card.locator('iframe')).toHaveAttribute('src',new RegExp(`term=moment%2F${id}`));}
});
