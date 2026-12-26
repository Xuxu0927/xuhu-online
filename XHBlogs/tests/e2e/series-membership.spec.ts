import {test,expect} from '@playwright/test';

test('collect, edit and restore an ordinary article through series management',async({page})=>{
 const base=process.env.E2E_BASE_URL||'http://localhost:18085';
 if(base!=='http://localhost:18085')throw new Error('Only isolated local content may be modified');
 const headers={Origin:base},token=Date.now(),title=`收录文章 ${token}`,groupTitle=`收录专栏 ${token}`;
 let articleId='',seriesId='';
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 const nav=page.getByRole('navigation',{name:'后台导航'});await expect(nav).toBeVisible();
 const original=(await (await page.request.get('/api/cms/collections/series')).json()).data;
 try{
  await nav.getByRole('button',{name:'文章',exact:true}).click();await page.getByRole('button',{name:'新建文章',exact:true}).click();
  await page.getByLabel('标题',{exact:true}).fill(title);await page.getByLabel('Markdown 正文',{exact:true}).fill('普通文章原始正文');await page.getByLabel('标签（逗号分隔）',{exact:true}).fill('通信, 测试');await page.getByLabel('心情',{exact:true}).fill('学习');
  await page.getByRole('button',{name:'发布文章',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'发布成功'})).toBeVisible();
  articleId=(await (await page.request.get('/api/cms/articles')).json()).data.find((x:{title:string})=>x.title===title).id;
  await nav.getByRole('button',{name:'专栏',exact:true}).click();await page.getByRole('button',{name:'新建专栏',exact:true}).click();await page.locator('details[name=series-items][open]').getByLabel('专栏名称',{exact:true}).fill(groupTitle);
  await page.locator('details[name=series-items][open]').getByLabel('搜索普通文章',{exact:true}).fill(title);await page.getByRole('button',{name:`收录文章 ${title}`,exact:true}).click();await expect(page.getByRole('status').filter({hasText:'文章已收录'})).toBeVisible();
  seriesId=(await (await page.request.get('/api/cms/collections/series')).json()).data.find((x:{title:string})=>x.title===groupTitle).id;
  const published=page.getByRole('region',{name:'已发布章节'});await published.locator('details').filter({hasText:title}).locator('summary').click();await published.getByRole('button',{name:'编辑章节',exact:true}).click();
  await expect(page.getByLabel('标题',{exact:true})).toHaveValue(title);await expect(page.getByLabel('心情',{exact:true})).toHaveValue('学习');await expect(page.getByLabel('标签（逗号分隔）',{exact:true})).toHaveValue('通信, 测试');
  await page.getByLabel('摘要',{exact:true}).fill('收录后完整编辑');await page.getByLabel('心情',{exact:true}).fill('完成');await page.getByLabel('Markdown 正文',{exact:true}).fill('收录后更新的正文');
  await page.getByRole('button',{name:'发布章节',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'发布成功'})).toBeVisible();
  await nav.getByRole('button',{name:'文章',exact:true}).click();await expect(page.locator('.admin-content-list')).not.toContainText(title);
  const moved=await page.request.get('/posts/'+articleId,{maxRedirects:0});
  expect(moved.status()).toBe(307);
  await page.goto(`/posts/${articleId}`);await expect(page).toHaveURL(`${base}/series/${seriesId}/${articleId}`);await expect(page.locator('#article-content')).toContainText('收录后更新的正文');
  for(const path of ['/posts','/timeline','/']){await page.goto(path);await expect(page.locator('body')).not.toContainText(title);}
  await page.goto('/admin');await nav.getByRole('button',{name:'专栏',exact:true}).click();await page.locator('summary').filter({hasText:groupTitle}).click();await page.getByRole('region',{name:'已发布章节'}).locator('summary').filter({hasText:title}).click();
  await page.getByRole('button',{name:'移回普通文章',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'已恢复到普通文章'})).toBeVisible();
  await nav.getByRole('button',{name:'文章',exact:true}).click();await expect(page.locator('.admin-content-list')).toContainText(title);
  const restored=(await (await page.request.get('/api/cms/articles')).json()).data.find((x:{id:string})=>x.id===articleId);expect(restored).toMatchObject({type:'post',mood:'完成',description:'收录后完整编辑',tags:['通信','测试'],content:'收录后更新的正文'});
  await page.goto(`/posts/${articleId}`);await expect(page).toHaveURL(`${base}/posts/${articleId}`);await expect(page.locator('#article-content')).toContainText('收录后更新的正文');
 }finally{
  if(articleId){await page.request.delete(`/api/cms/chapters/${articleId}?seriesId=${seriesId}`,{headers});await page.request.delete(`/api/cms/articles/${articleId}?type=post`,{headers});}
  await page.request.put('/api/cms/collections/series',{headers,data:original});
 }
});
