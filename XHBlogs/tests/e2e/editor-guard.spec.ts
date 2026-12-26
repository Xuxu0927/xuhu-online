import {test,expect} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

test.beforeEach(async({page,baseURL})=>{
 if(baseURL!=='http://localhost:18085')throw Error('Isolated local content only');
 await page.goto('/admin/login');
 await page.getByLabel('用户名').fill('test-admin');
 await page.getByLabel('密码').fill('local-e2e-password-123');
 await page.getByRole('button',{name:'登录',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'后台导航'})).toBeVisible();
});
test('configuration changes are protected on navigation',async({page})=>{
 const nav=page.getByRole('navigation',{name:'后台导航'});
 await nav.getByRole('button',{name:'网站设置',exact:true}).click();
 const editor=page.getByRole('region',{name:'网站设置配置'});
 await editor.getByText('基本信息',{exact:true}).click();
 const name=editor.getByLabel('网站标题',{exact:true});
 await name.fill('站点名称临时改动');
 await nav.getByRole('button',{name:'文章',exact:true}).click();
 await page.getByRole('button',{name:'继续编辑',exact:true}).click();
 await expect(name).toHaveValue('站点名称临时改动');
 await nav.getByRole('button',{name:'文章',exact:true}).click();
 await page.getByRole('button',{name:'放弃修改',exact:true}).click();
 await expect(page.getByRole('button',{name:'新建文章',exact:true})).toBeVisible();
});
test('folder import checks missing images, then uploads referenced files to a draft only',async({page})=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'folder-import-'));
 const title='笔记导入'+Date.now();
 try{
  fs.writeFileSync(path.join(dir,'note.md'),'# '+title+'\n\n![图](lake.webp)\n\n$x_1^2$');
  fs.writeFileSync(path.join(dir,'missing.md'),'# 缺图\n\n![图](missing.png)');
  fs.copyFileSync(path.resolve('public/images/site/lake-640.webp'),path.join(dir,'lake.webp'));
  await page.getByLabel('选择 Markdown 与配图文件夹').setInputFiles(dir);
  const dialog=page.getByRole('dialog',{name:'导入预览'});
  await expect(dialog.getByText(/缺图或格式不支持/)).toBeVisible();
  await dialog.getByRole('button',{name:'生成 1 篇草稿'}).click();
  await expect(dialog).not.toBeVisible();
  const drafts=(await (await page.request.get('/api/cms/drafts')).json()).data;
  expect(drafts.find((item:{title:string})=>item.title===title)?.content).toMatch(/!\[图\]\(\/uploads\/articles\/[^)]*\.webp\)/);
  const articles=(await (await page.request.get('/api/cms/articles')).json()).data;
  expect(articles.some((item:{title:string})=>item.title===title)).toBe(false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
