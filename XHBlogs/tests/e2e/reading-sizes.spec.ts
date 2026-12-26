import {test,expect} from '@playwright/test';

test('reading defaults preview and save distinct pixel sizes for each device',async({page})=>{
 const config:Record<string,unknown>={title:'阅读测试'};
 await page.route('**/api/cms/**',async route=>{
  const request=route.request();
  const path=new URL(request.url()).pathname.split('/api/cms/')[1];
  if(path==='config'&&request.method()==='PUT')Object.assign(config,request.postDataJSON());
  await route.fulfill({json:path==='auth/session'?{success:true,username:'editor'}:{success:true,data:path==='config'?config:[]}});
 });
 await page.goto('/admin/settings');
 await page.getByText('阅读字号',{exact:true}).click();
 const fields=[
  ['电脑端默认正文字号','20','23'],['电脑端默认公式字号','24','29'],
  ['手机端默认正文字号','18','16'],['手机端默认公式字号','20','30'],
 ];
 for(const [name,initial,next] of fields){
  const select=page.getByLabel(name,{exact:true});
  await expect(select).toHaveValue(initial);
  await expect(select.locator('option')).toHaveCount(15);
  await select.selectOption(next);
 }
 const samples=page.locator('.reading-size-preview');
 await expect(samples.first()).toHaveCSS('font-size','23px');
 await expect(samples.first().locator('.katex-display>.katex')).toHaveCSS('font-size','29px');
 await expect(samples.last().locator('p .katex')).toHaveCSS('font-size','18.56px');
 await expect(samples.last().locator('.katex-display>.katex')).toHaveCSS('font-size','30px');
 const save=page.getByRole('button',{name:'保存网站设置',exact:true});
 await page.getByRole('button',{name:'JSON',exact:true}).click();
 const editor=page.getByLabel('网站设置 JSON');
 const raw=await editor.inputValue();
 await editor.fill(JSON.stringify({...JSON.parse(raw),mobileBodyPx:31}));
 await expect(save).toBeDisabled();
 await editor.fill(raw);
 await save.click();
 await expect.poll(()=>config).toMatchObject({
  title:'阅读测试',desktopBodyPx:23,desktopEquationPx:29,mobileBodyPx:16,mobileEquationPx:30,
 });
});
