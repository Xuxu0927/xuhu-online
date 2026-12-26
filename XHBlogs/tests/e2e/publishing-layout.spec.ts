import {test,expect,type Page} from '@playwright/test';
const base=process.env.E2E_BASE_URL||'http://localhost:18085';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAKAAAABaCAIAAACwpMoFAAAA6UlEQVR4nO3RAQkAIBDAwNf+nTWFCOMuwWBr5gxd+3cAbxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGxxkcZ3CcwXEGT9sFl4MBsxU5rv4AAAAASUVORK5CYII=','base64');
test.beforeAll(()=>{if(!/^http:\/\/localhost:1808[125]\/?$/.test(base))throw new Error('Local isolated tests only');});
async function login(page:Page){await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.getByRole('navigation',{name:'后台导航'})).toBeVisible();}
test('all section headings share placement and size, with functional article search',async({page})=>{
 await page.setViewportSize({width:1440,height:1000});const positions=[];
 for(const url of ['/photowall','/posts','/moments','/projects','/music','/friends','/about','/timeline']){
  await page.goto(url);const header=page.getByTestId('page-header').first();await expect(header).toBeVisible();
  await expect.poll(()=>header.evaluate(node=>{for(let parent:Element|null=node;parent;parent=parent.parentElement){const transform=getComputedStyle(parent).transform;if(transform!=='none'){const matrix=new DOMMatrix(transform);if(Math.abs(matrix.m42)>.01)return false;}}return true;})).toBe(true);
  const heading=header.locator('h1');const box=await heading.boundingBox();const style=await heading.evaluate(node=>({size:getComputedStyle(node).fontSize,weight:getComputedStyle(node).fontWeight}));positions.push({url,x:box!.x,y:box!.y,...style});
  if(['/music','/friends','/about'].includes(url))await expect(header.locator('input')).toHaveCount(0);
 }
 for(const item of positions){expect(item.x,item.url).toBe(positions[0].x);expect(item.y,item.url).toBeCloseTo(positions[0].y,1);expect(item.size,item.url).toBe(positions[0].size);expect(item.weight,item.url).toBe(positions[0].weight);}
 await page.goto('/posts');await page.getByRole('searchbox',{name:'搜索文章'}).fill('no-such-article-unique-test');await expect(page.getByTestId('post-card')).toHaveCount(0);await expect(page.getByRole('status')).toContainText('没有找到');await page.getByRole('searchbox').fill('');
 await page.goto('/friends');await expect(page.getByText('返回上一级',{exact:true})).toHaveCount(0);
 for(const url of ['/photowall','/moments','/about']){await page.setViewportSize({width:390,height:844});await page.goto(url);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
});
test('drop uploads an article image, save and publish from drafts, delete cleans the exclusive image',async({page})=>{
 await login(page);await page.getByRole('button',{name:'新建文章',exact:true}).click();const title=`直接发布验证 ${Date.now()}`;
 await page.getByLabel('标题',{exact:true}).fill(title);await page.getByLabel('Markdown 正文').fill('正文内容\n');
 const uploaded=page.waitForResponse(response=>response.url().includes('/api/cms/uploads?category=articles')&&response.request().method()==='POST');
 await page.getByLabel('Markdown 正文').evaluate((node,bytes)=>{const data=new DataTransfer();data.items.add(new File([Uint8Array.from(bytes)],'本地风景.png',{type:'image/png'}));node.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));},[...png]);
 const result=await uploaded;expect(result.status()).toBe(200);const url=(await result.json()).url;
 await expect(page.getByLabel('Markdown 正文')).toHaveValue(new RegExp('/uploads/articles/'));await expect(page.getByRole('button',{name:'加入发布队列'})).toHaveCount(0);
 await page.getByRole('button',{name:'保存草稿',exact:true}).click();await expect(page.getByRole('status')).toContainText('草稿已保存');
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'草稿箱',exact:true}).click();
 const item=page.locator('details').filter({has:page.locator('.admin-disclosure-title',{hasText:title})});await item.locator('summary').click();await item.getByRole('button',{name:'发布草稿',exact:true}).click();await expect(page.getByRole('status')).toContainText('发布成功');
 const published=(await (await page.request.get('/api/cms/articles')).json()).data.find((value:{title:string})=>value.title===title);expect(published.content).toContain(url);
 expect((await page.request.get(url)).status()).toBe(200);
 const deleted=await page.request.delete(`/api/cms/articles/${published.id}`,{headers:{Origin:base}});expect(deleted.status()).toBe(200);expect((await deleted.json()).deletedImages).toBe(1);expect((await page.request.get(url)).status()).toBe(404);
});
test('moment photos are card backgrounds on the list and home, with readable text',async({page})=>{
 await login(page);const id=`moment-bg-${Date.now()}`;const image='/images/site/lake.webp';
 await page.request.post('/api/cms/moments',{data:{id,date:new Date().toISOString(),content:'卡片背景验证文字',location:'测试',images:[image]},headers:{Origin:base}});
 try{for(const url of ['/moments','/']){await page.goto(url);const card=url==='/moments'?page.locator(`[data-moment-id="${id}"]`):page.locator('a[href="/moments"]').filter({has:page.locator('.moment-backdrop')});await expect(card.locator('.moment-backdrop img')).toHaveAttribute('src',image);await expect(card).toContainText('卡片背景验证文字');await expect(card.locator('.moment-backdrop-shade')).toBeVisible();}}
 finally{await page.request.delete(`/api/cms/moments/${id}`,{headers:{Origin:base}});}
});
test('admin primary commands share the header slot and mail links stay in the current tab',async({page})=>{
 await login(page);for(const section of ['说说','音乐','相册','友链','项目']){await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:section,exact:true}).click();await expect(page.locator('#admin-section-actions-slot button').first()).toBeVisible();}
 await page.goto('/');const mail=page.getByRole('link',{name:'发送邮件',exact:true});await expect(mail).toHaveAttribute('href',/^mailto:/);await expect(mail).toHaveAttribute('target','_self');
});
