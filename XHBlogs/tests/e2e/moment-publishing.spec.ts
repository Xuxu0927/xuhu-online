import {test,expect} from '@playwright/test';

test('new and previously loaded moments publish and retain edits',async({page})=>{
 const base=process.env.E2E_BASE_URL||'http://localhost:18081';
 if(!/^http:\/\/localhost:1808[125]\/?$/.test(base))throw new Error('Isolated local test only');
 await page.goto('/admin/login');
 await page.getByLabel('用户名').fill('test-admin');
 await page.getByLabel('密码').fill('local-e2e-password-123');
 await page.getByRole('button',{name:'登录',exact:true}).click();
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'说说',exact:true}).click();
 await page.getByRole('button',{name:'新建说说',exact:true}).click();
 const content=`说说发布回归 ${Date.now()}`;
 await page.getByLabel('说说内容').fill(content);
 await page.getByLabel('位置',{exact:true}).fill('本地验证');
 const created=page.waitForResponse(response=>response.url().endsWith('/api/cms/moments')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'发布说说',exact:true}).click();
 expect((await created).status()).toBe(200);
 const item=page.locator('details').filter({has:page.locator('.admin-disclosure-title',{hasText:content})});
 await item.locator('summary').click();await item.getByRole('button',{name:'编辑',exact:true}).click();
 await page.getByLabel('说说内容').fill(content+' 已修改');
 const edited=page.waitForResponse(response=>response.url().endsWith('/api/cms/moments')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'发布说说',exact:true}).click();
 const result=await edited;expect(result.status()).toBe(200);
 expect(result.request().postDataJSON()).not.toHaveProperty('type');
 await page.reload();await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'说说',exact:true}).click();
 await expect(page.locator('.admin-disclosure-title',{hasText:content+' 已修改'})).toBeVisible();
 await page.request.delete(`/api/cms/moments/${result.request().postDataJSON().id}`,{headers:{Origin:base}});
});
