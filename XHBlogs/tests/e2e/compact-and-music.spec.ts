import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('../.backups/e2e/content');
const moment=path.join(root,'moments','compact-check.md');
function wav(){
 const samples=8000,buffer=Buffer.alloc(44+samples*2);buffer.write('RIFF');buffer.writeUInt32LE(buffer.length-8,4);buffer.write('WAVEfmt ',8);buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(8000,24);buffer.writeUInt32LE(16000,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write('data',36);buffer.writeUInt32LE(samples*2,40);return buffer;
}
test.beforeAll(()=>{if(process.env.E2E_BASE_URL&&!/^http:\/\/localhost:1808[15]\/?$/.test(process.env.E2E_BASE_URL))throw new Error('Local isolated tests only');fs.mkdirSync(path.dirname(moment),{recursive:true});fs.writeFileSync(moment,'---\ndate: 2026-10-13\nlocation: 本地测试\nimages: []\n---\n'+('这是一条用于验证折叠展示的说说，所有内容都应保留。\n').repeat(20));});
test.afterAll(()=>fs.rmSync(moment,{force:true}));
async function login(page:import('@playwright/test').Page){await page.goto('/admin',{waitUntil:'domcontentloaded'});await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.locator('.admin-navigation')).toBeVisible();}

test('compact public cards retain all expandable moment content',async({page},info)=>{
 await page.setViewportSize({width:1440,height:1000});await page.goto('/posts',{waitUntil:'domcontentloaded'});
 const cards=page.getByTestId('post-card');await expect(cards.first()).toBeVisible();expect((await cards.first().boundingBox())!.width).toBeLessThan(340);
 await page.goto('/moments',{waitUntil:'domcontentloaded'});const card=page.locator('[data-moment-id="compact-check"]');await expect(card).toBeVisible();
 const content=card.getByTestId('moment-content');const initialHeight=(await content.boundingBox())!.height;
 await card.getByRole('button',{name:'展开全文',exact:true}).click();expect((await content.boundingBox())!.height).toBeGreaterThan(initialHeight*2);await card.getByRole('button',{name:'收起',exact:true}).click();
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:info.outputPath('compact-moments.png'),fullPage:true});
});

test('backend lists start collapsed and expand when editing',async({page},info)=>{
 await login(page);await expect(page.locator('.admin-content-list details[open]')).toHaveCount(0);await page.locator('.admin-content-list summary').first().click();await expect(page.locator('.admin-content-list details[open]')).toHaveCount(1);
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();await expect(page.locator('.config-group[open]')).toHaveCount(0);
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'相册',exact:true}).click();await expect(page.getByRole('region',{name:'相册配置'})).toBeVisible();await expect(page.locator('.admin-config-disclosure[open]')).toHaveCount(0);await page.screenshot({path:info.outputPath('collapsed-admin.png'),fullPage:true});
});

test('uploaded music survives save and plays without the external music API',async({page})=>{
 await login(page);await page.request.put('/api/cms/config',{data:{uploadedMusic:[]},headers:{Origin:process.env.E2E_BASE_URL||'http://localhost:18081'}});await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'音乐',exact:true}).click();const editor=page.getByRole('region',{name:'音乐管理'});
 await editor.getByLabel('上传音乐文件').setInputFiles({name:'local-sound.wav',mimeType:'audio/wav',buffer:wav()});await expect(page.getByRole('status')).toContainText('音乐已上传');
 await editor.getByLabel('曲名',{exact:true}).last().fill('测试上传音乐');await editor.getByLabel('歌手',{exact:true}).last().fill('本地歌手');
 await editor.getByLabel('导入歌词',{exact:true}).setInputFiles({name:'local.lrc',mimeType:'text/plain',buffer:Buffer.from('[00:00.00]测试歌词第一句\n[00:00.50]测试歌词第二句')});await expect(editor.getByLabel('歌词',{exact:true})).toContainText('测试歌词第二句');
 await editor.getByText('网易云歌曲',{exact:true}).click();await editor.getByLabel('网易云歌曲 ID（每行一个）',{exact:true}).fill('123');await page.getByRole('button',{name:'保存音乐列表'}).click();await expect(page.getByRole('status')).toContainText('音乐列表已保存');
 await page.reload();await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'音乐',exact:true}).click();await expect(page.getByRole('region',{name:'音乐管理'}).locator('details[open]')).toHaveCount(0);await expect(page.getByText('测试上传音乐',{exact:true})).toBeVisible();
 await page.route('**/api/music?*',route=>route.fulfill({status:503,contentType:'application/json',body:'[]'}));await page.goto('/music',{waitUntil:'domcontentloaded'});
 const audio=page.locator('audio').first();await expect(audio).toHaveAttribute('src',/\/uploads\/\w{32}\.wav/);
 const url=await audio.getAttribute('src');const range=await page.request.get(url!,{headers:{Range:'bytes=0-43'}});expect(range.status()).toBe(206);expect((await range.body()).length).toBe(44);
 await page.getByRole('button',{name:'播放音乐',exact:true}).click();await expect.poll(()=>audio.evaluate((element:HTMLAudioElement)=>element.currentTime)).toBeGreaterThan(0);
 await expect(page.getByText('测试歌词第二句',{exact:true}).first()).toBeVisible();
});
