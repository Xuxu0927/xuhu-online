import {test,expect} from '@playwright/test';
test('account settings and concise admin text',async({page})=>{
 let changed:unknown;
 await page.route('**/api/cms/**',async route=>{
  const path=new URL(route.request().url()).pathname.split('/api/cms/')[1];
  if(path==='auth/password'){changed=route.request().postDataJSON();await route.fulfill({json:{success:true}});return;}
  await route.fulfill({json:path==='auth/session'?{success:true,username:'original-owner'}:{success:true,data:path==='config'?{}:[]}});
 });
 await page.goto('/admin/settings');
 await page.getByText('账号与密码',{exact:true}).click();
 await expect(page.getByLabel('用户名',{exact:true})).toHaveValue('original-owner');
 await page.getByLabel('用户名',{exact:true}).fill('new-owner');
 await page.getByLabel('当前密码',{exact:true}).fill('current-password-123');
 await page.getByRole('button',{name:'保存并重新登录'}).click();
 await expect(page).toHaveURL(/admin\/login/);
 expect(changed).toEqual({currentPassword:'current-password-123',newUsername:'new-owner'});
});
