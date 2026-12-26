import {test,expect} from '@playwright/test';

test('independently create, import, publish and order series chapters',async({page})=>{
 const base=process.env.E2E_BASE_URL||'http://localhost:18085';
 if(base!=='http://localhost:18085')throw new Error('Only isolated local content may be modified');
 const headers={Origin:base},token=Date.now(),title=`通信原理独立专栏 ${token}`,chapterTitle=`独立第一章 ${token}`;
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 const nav=page.getByRole('navigation',{name:'后台导航'});await expect(nav).toBeVisible();
 const original=(await (await page.request.get('/api/cms/collections/series')).json()).data;
 let groupId='';
 try{
  await nav.getByRole('button',{name:'专栏',exact:true}).click();await page.getByRole('button',{name:'新建专栏',exact:true}).click();
  await page.locator('details[name=series-items][open]').getByLabel('专栏名称',{exact:true}).fill(title);await page.locator('details[name=series-items][open]').getByLabel('专栏简介',{exact:true}).fill('独立创建和上传章节');
  await expect(page.getByRole('checkbox',{name:/收录文章/})).toHaveCount(0);
  await page.getByRole('button',{name:'新建章节',exact:true}).last().click();
  await page.getByLabel('标题',{exact:true}).fill(chapterTitle);await page.getByLabel('Markdown 正文',{exact:true}).fill('# 第一节\n\n独立正文 $x_1^2$');
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'草稿已保存'})).toBeVisible();
  let drafts=(await (await page.request.get('/api/cms/drafts')).json()).data;expect(drafts.some((x:{title:string})=>x.title===chapterTitle)).toBe(false);
  await page.getByRole('button',{name:'发布章节',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'发布成功'})).toBeVisible();
  const group=(await (await page.request.get('/api/cms/collections/series')).json()).data.find((x:{title:string})=>x.title===title);groupId=group.id;
  await expect(page.getByRole('button',{name:'导入章节 MD',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'导入章节 MD',exact:true}).click();
  await page.getByLabel('导入专栏 Markdown',{exact:true}).setInputFiles([
   {name:'02.md',mimeType:'text/markdown',buffer:Buffer.from(`---\ntitle: 独立第二章 ${token}\n---\n\n# 第二节\n\n第二章正文`)},
   {name:'03.md',mimeType:'text/markdown',buffer:Buffer.from(`---\ntitle: 独立第三章 ${token}\n---\n\n# 第三节\n\n第三章正文`)}
  ]);
  await expect(page.getByRole('status').filter({hasText:'已导入 2 个章节草稿'})).toBeVisible();
  const second=page.getByRole('region',{name:'章节草稿'}).locator('details').filter({hasText:`独立第二章 ${token}`});
  await second.locator('summary').click();await second.getByRole('button',{name:'编辑草稿',exact:true}).click();
  await expect(page.getByLabel('Markdown 正文',{exact:true})).toHaveValue(/第二章正文/);await page.getByRole('button',{name:'发布章节',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'发布成功'})).toBeVisible();
  const published=page.getByRole('region',{name:'已发布章节'});await published.locator('details').filter({hasText:`独立第二章 ${token}`}).locator('summary').click();
  await page.getByRole('button',{name:`上移章节 独立第二章 ${token}`,exact:true}).click();await page.getByRole('button',{name:'保存专栏',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'专栏已保存'})).toBeVisible();
  const posts=(await (await page.request.get('/api/cms/articles')).json()).data;expect(posts.some((x:{title:string})=>x.title.includes(String(token)))).toBe(false);
  await nav.getByRole('button',{name:'文章',exact:true}).click();await expect(page.locator('.admin-content-list')).not.toContainText(chapterTitle);
  await page.goto(`/series/${groupId}`);const rows=page.getByTestId('series-article');await expect(rows).toHaveCount(2);await expect(rows.first()).toContainText(`独立第二章 ${token}`);await rows.first().click();
  await expect(page).toHaveURL(new RegExp(`/series/${groupId}/chapter-`));await expect(page.getByRole('region',{name:'专栏阅读'})).toContainText('第 1 / 2 章');
  await page.getByRole('link',{name:`下一篇：${chapterTitle}`,exact:true}).click();await expect(page.locator('#article-content')).toContainText('独立正文');await expect(page.locator('.katex-error')).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const path of ['/posts','/timeline','/']){await page.goto(path);await expect(page.locator('body')).not.toContainText(chapterTitle);}
 }finally{
  const chapters=(await (await page.request.get('/api/cms/chapters')).json()).data;
  for(const chapter of chapters.filter((x:{seriesId:string})=>x.seriesId===groupId))await page.request.delete(`/api/cms/chapters/${chapter.id}?seriesId=${groupId}`,{headers});
  const drafts=(await (await page.request.get('/api/cms/drafts?type=chapter')).json()).data;
  for(const draft of drafts.filter((x:{seriesId:string})=>x.seriesId===groupId))await page.request.delete(`/api/cms/drafts/${draft.id}?type=chapter`,{headers});
  if(!groupId){const groups=(await (await page.request.get('/api/cms/collections/series')).json()).data;groupId=groups.find((x:{title:string})=>x.title===title)?.id||'';}
  await page.request.put('/api/cms/collections/series',{headers,data:original});
 }
});
