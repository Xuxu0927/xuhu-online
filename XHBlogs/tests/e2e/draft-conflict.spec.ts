import {expect,test,type Page} from '@playwright/test';
test('two editor tabs keep both bodies and resume the draft instead of editing the live version',async({page,context})=>{
 const base=process.env.E2E_BASE_URL||'http://localhost:18085';
 if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('Use isolated local content');
 const id='edit-'+Date.now(),title='双窗口 '+id,headers={Origin:base};
 await page.goto('/admin/login');
 await page.getByLabel('用户名').fill('test-admin');
 await page.getByLabel('密码').fill('local-e2e-password-123');
 await page.getByRole('button',{name:'登录',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'后台导航'})).toBeVisible();
 const payload={id,title,type:'post',content:'已发布版本',date:new Date().toISOString()};
 const published=await page.request.post('/api/cms/operations',{headers,data:{operations:[{kind:'publish',operationId:id,resourceId:id,payload}]}});
 expect((await published.json()).success).toBe(true);
 const second=await context.newPage();
 const open=async(tab:Page)=>{
  await tab.goto('/admin');
  await tab.getByLabel('展开 '+title,{exact:true}).click();
  await tab.getByRole('button',{name:'编辑 '+title,exact:true}).click();
  return tab.getByLabel('Markdown 正文',{exact:true});
 };
 try{
  const firstText=await open(page),secondText=await open(second);
  await expect(firstText).toHaveValue('已发布版本');
  await expect(secondText).toHaveValue('已发布版本');
  await firstText.fill('窗口一');
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();
  await expect(page.getByText('已保存',{exact:true})).toBeVisible();
  await secondText.fill('窗口二');
  await second.getByRole('button',{name:'保存草稿',exact:true}).click();
  await second.getByRole('button',{name:'另存草稿副本'}).click();
  await expect(second.getByText('已另存为草稿副本')).toBeVisible();
  await expect(await open(page)).toHaveValue('窗口一');
  await page.getByText(/对照发布稿/).click();
  await expect(page.getByText('已发布版本',{exact:true})).toBeVisible();
  const drafts=(await (await page.request.get('/api/cms/drafts')).json()).data.filter((r:{title:string})=>r.title.startsWith(title));
  expect(drafts.map((r:{content:string})=>r.content).sort()).toEqual(['窗口一','窗口二'].sort());
 }finally{
  await second.close();
  for(const item of (await (await page.request.get('/api/cms/drafts')).json()).data){
   if(item.title.startsWith(title))await page.request.delete('/api/cms/drafts/'+item.id,{headers});
  }
  await page.request.delete('/api/cms/articles/'+id,{headers});
 }
});
