import {test,expect} from '@playwright/test';
async function login(page:any){
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.getByRole('heading',{name:'网站管理',exact:true,level:1})).toBeVisible();
}
test('date editor uses Beijing time and preserves article comment opt-out in draft',async({page})=>{
 await login(page);await page.getByRole('button',{name:'新建文章',exact:true}).click();
 const date=page.getByLabel('发布日期');await expect(date).toHaveAttribute('type','datetime-local');
 await date.fill('2026-10-13T12:15');await page.getByLabel('标题',{exact:true}).fill('Beijing date verification');await page.getByLabel('开启文章评论').uncheck();
 const saved=page.waitForResponse(response=>response.url().endsWith('/api/cms/drafts')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'保存草稿',exact:true}).click();const response=await saved;
 const data=response.request().postDataJSON();expect(data.date).toBe('2026-10-13T12:15:00+08:00');expect(data.commentsEnabled).toBe(false);
 await page.request.delete(`/api/cms/drafts/${data.id}?type=post`,{headers:{Origin:new URL(page.url()).origin}});
});
test('random image response preserves settings typed during the request',async({page})=>{
 await login(page);await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();
 const editor=page.getByRole('region',{name:'网站设置配置'});await editor.getByText('图片与外观',{exact:true}).click();
 let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);
 await page.route('**/api/cms/collections/albums',async route=>{await gate;await route.continue();});
 await editor.getByRole('button',{name:'随机',exact:true}).first().click();
 await editor.getByText('基本信息',{exact:true}).click();await editor.getByLabel('网站标题',{exact:true}).fill('Unsaved title survives random image');release();
 await expect(editor.getByLabel('头像',{exact:true})).toHaveValue(/\/images\/(backgrounds|site)\//);
 await editor.getByRole('button',{name:'JSON',exact:true}).click();const config=JSON.parse(await editor.getByLabel('网站设置 JSON').inputValue());expect(config.title).toBe('Unsaved title survives random image');
});
test('comment switches belong to comment settings and preserve other form edits',async({page})=>{
 await login(page);
 await expect(page.getByText('首页评论',{exact:true})).toHaveCount(0);
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();
 const editor=page.getByRole('region',{name:'网站设置配置'});await editor.getByText('评论',{exact:true}).click();
 const checkbox=editor.getByRole('checkbox',{name:'首页',exact:true});await checkbox.setChecked(true);
 await editor.getByText('基本信息',{exact:true}).click();await editor.getByLabel('网站标题',{exact:true}).fill('Unsaved title survives comment edit');
 await editor.getByRole('button',{name:'JSON',exact:true}).click();const config=JSON.parse(await editor.getByLabel('网站设置 JSON').inputValue());expect(config.title).toBe('Unsaved title survives comment edit');expect(config.commentPages.home).toBe(true);
});

test('disabled moment comments hide entry as well as iframe',async({page})=>{
 await login(page);const headers={Origin:new URL(page.url()).origin};const original=(await (await page.request.get('/api/cms/config')).json()).data;
 const id='comment-visibility-test';await page.request.post('/api/cms/moments',{headers,data:{id,date:'2026-10-13',content:'Comment visibility test',location:'',images:[]}});
 try{
  await page.request.put('/api/cms/config',{headers,data:{commentPages:{...original.commentPages,moments:false}}});await page.goto('/moments');await expect(page.getByRole('button',{name:'展开评论'})).toHaveCount(0);await expect(page.locator('iframe[title^="评论"]')).toHaveCount(0);
 }finally{await page.request.put('/api/cms/config',{headers,data:{commentPages:original.commentPages||{}}});await page.request.delete(`/api/cms/moments/${id}`,{headers});}
});
