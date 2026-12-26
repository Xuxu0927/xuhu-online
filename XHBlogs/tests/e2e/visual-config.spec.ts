import {test,expect} from '@playwright/test';

async function login(page:import('@playwright/test').Page){
 await page.goto('/admin');
 await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 await expect(page.getByRole('heading',{name:'网站管理',exact:true,level:1})).toBeVisible();
}
test('visual settings and JSON roundtrip without losing advanced fields',async({page},info)=>{
 await login(page);await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();
 const editor=page.getByRole('region',{name:'网站设置配置'});
 await expect(editor.locator('details[open]')).toHaveCount(0);
 await editor.getByText('基本信息',{exact:true}).click();
 await editor.getByLabel('网站标题',{exact:true}).fill('可视化配置测试');
 await editor.getByRole('button',{name:'JSON',exact:true}).click();
 const raw=editor.getByLabel('网站设置 JSON');const value=JSON.parse(await raw.inputValue());
 expect(value.title).toBe('可视化配置测试');value.counts={photos:321};value.footerBadges=[];
 await raw.fill(JSON.stringify(value));await editor.getByRole('button',{name:'可视化',exact:true}).click();
 await editor.getByText('基本信息',{exact:true}).click();
 await editor.getByLabel('个人简介',{exact:true}).fill('改写 JSON 的可视化界面');
 await editor.getByRole('button',{name:'JSON',exact:true}).click();
 const edited=JSON.parse(await raw.inputValue());expect(edited.counts.photos).toBe(321);expect(edited.footerBadges).toEqual([]);
 await raw.fill('{broken');await expect(editor.getByRole('alert')).toContainText('JSON 格式有误');await expect(page.getByRole('button',{name:'保存网站设置'})).toBeDisabled();await expect(editor.getByRole('button',{name:'可视化',exact:true})).toBeDisabled();
 await raw.fill(JSON.stringify(edited));await page.getByRole('button',{name:'保存网站设置'}).click();await expect(page.getByRole('status')).toContainText('配置已保存');
 await page.reload();await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();await expect(page.getByLabel('网站标题',{exact:true})).toHaveValue('可视化配置测试');
 const wasDark=await page.locator('html').evaluate(element=>element.classList.contains('dark'));await page.getByRole('button',{name:'切换明暗模式'}).click();await expect.poll(()=>page.locator('html').evaluate(element=>element.classList.contains('dark'))).toBe(!wasDark);await page.screenshot({path:info.outputPath('admin-settings.png'),fullPage:true});
});
test('collections support forms, ordering and JSON editing',async({page},info)=>{
 await login(page);const nav=page.getByRole('navigation',{name:'后台导航'});
 for(const [section,name,field] of [['相册','相册','相册名称'],['友链','友链','友链名称'],['项目','项目','项目名称']]){
  await nav.getByRole('button',{name:section,exact:true}).click();
  const editor=page.getByRole('region',{name:`${name}配置`});
  await editor.getByRole('button',{name:'JSON',exact:true}).click();await editor.getByLabel(`${name} JSON`).fill('[]');await editor.getByRole('button',{name:'可视化',exact:true}).click();
  await page.getByRole('button',{name:`新建${name}`,exact:true}).click();await editor.getByLabel(field,{exact:true}).fill('第一项');
  if(name==='相册'){
   await editor.getByRole('button',{name:'添加照片',exact:true}).click();await editor.getByLabel('照片 1',{exact:true}).fill('https://example.com/photo.jpg');await editor.getByLabel('说明',{exact:true}).fill('照片说明');
  }
  await page.getByRole('button',{name:`新建${name}`,exact:true}).click();await editor.getByLabel(field,{exact:true}).nth(1).fill('第二项');
  await editor.getByRole('button',{name:`上移${name} 2`,exact:true}).click();await expect(editor.getByLabel(field,{exact:true}).first()).toHaveValue('第二项');
  await page.getByRole('button',{name:`保存${name}`,exact:true}).click();await expect(page.getByRole('status')).toContainText('配置已保存');
  await editor.getByRole('button',{name:'JSON',exact:true}).click();expect(JSON.parse(await editor.getByLabel(`${name} JSON`).inputValue())[0][name==='相册'?'title':'name']).toBe('第二项');
 }
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('admin-collection-mobile.png'),fullPage:true});
});

test('photo upload prevents reordering until its target is updated',async({page})=>{
 await login(page);await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'相册',exact:true}).click();
 const editor=page.getByRole('region',{name:'相册配置'});
 await editor.getByRole('button',{name:'JSON',exact:true}).click();await editor.getByLabel('相册 JSON').fill('[]');await editor.getByRole('button',{name:'可视化',exact:true}).click();
 await page.getByRole('button',{name:'新建相册',exact:true}).click();
 for(let i=0;i<2;i++)await editor.getByRole('button',{name:'添加照片',exact:true}).click();
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/cms/uploads',async route=>{await gate;await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({url:'/uploads/guarded.webp'})});});
 await editor.locator('.config-photo').nth(1).locator('input[type=file]').setInputFiles({name:'image.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
 await expect(editor.getByRole('button',{name:'移除照片',exact:true}).first()).toBeDisabled();await expect(editor.getByRole('button',{name:'JSON',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'保存相册',exact:true})).toBeDisabled();
 release();await expect(editor.getByLabel('照片 2',{exact:true})).toHaveValue('/uploads/guarded.webp');await expect(editor.getByLabel('照片 1',{exact:true})).toHaveValue('');
 await expect(page.getByRole('button',{name:'保存相册',exact:true})).toBeEnabled();
});

test('switching configuration cannot save the previous collection while loading',async({page})=>{
 await login(page);const nav=page.getByRole('navigation',{name:'后台导航'});
 await nav.getByRole('button',{name:'项目',exact:true}).click();await expect(page.getByRole('region',{name:'项目配置'})).toBeVisible();
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/cms/collections/albums',async route=>{if(route.request().method()!=='GET'){await route.continue();return;}await gate;await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[{id:'preserved',title:'保留的相册',photos:[]}]})});});
 await nav.getByRole('button',{name:'相册',exact:true}).click();await expect(page.getByText('正在读取配置…',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'保存相册',exact:true})).toHaveCount(0);
 release();await expect(page.getByLabel('相册名称',{exact:true})).toHaveValue('保留的相册');
});
