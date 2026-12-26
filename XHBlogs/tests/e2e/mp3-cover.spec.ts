import {test,expect} from '@playwright/test';
import path from 'node:path';
test('MP3 embedded cover fills automatically and persists after saving',async({page})=>{
 if(process.env.E2E_BASE_URL&&!/^http:\/\/localhost:18085\/?$/.test(process.env.E2E_BASE_URL))throw new Error('Use isolated local test site');
 await page.goto('/admin');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'音乐',exact:true}).click();
 const editor=page.getByRole('region',{name:'音乐管理'});
 await editor.getByLabel('上传音乐文件').setInputFiles(path.resolve('../.backups/e2e/cover-upload.mp3'));
 await expect(page.getByRole('status')).toContainText('已自动识别封面');
 const input=editor.getByLabel('封面地址',{exact:true}).last();await expect(input).toHaveValue(/^\/uploads\/[a-f0-9]{32}\.webp$/);const cover=await input.inputValue();
 const preview=editor.getByAltText('音乐封面预览').last();await expect(preview).toBeVisible();await expect.poll(()=>preview.evaluate((element:HTMLImageElement)=>element.naturalWidth)).toBeGreaterThan(0);
 await editor.getByLabel('曲名',{exact:true}).last().fill('自动封面测试');await page.getByRole('button',{name:'保存音乐列表'}).click();await expect(page.getByRole('status')).toContainText('音乐列表已保存');
 await page.reload();await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'音乐',exact:true}).click();await page.getByText('自动封面测试',{exact:true}).last().click();await expect(editor.getByLabel('封面地址',{exact:true}).last()).toHaveValue(cover);
 await page.goto('/music');await page.getByRole('button',{name:'歌单',exact:true}).click();await page.getByText('自动封面测试',{exact:true}).last().click();await expect(page.locator(`img[src="${cover}"]`).first()).toBeVisible();
});
