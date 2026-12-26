import {test,expect} from '@playwright/test';
async function login(page:any){await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.getByRole('heading',{name:'网站管理',exact:true,level:1})).toBeVisible();}
test('custom labels save through visual settings and render publicly',async({page})=>{
 await login(page);const headers={Origin:new URL(page.url()).origin},original=(await(await page.request.get('/api/cms/config')).json()).data;
 try{
  await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();const editor=page.getByRole('region',{name:'网站设置配置'});
  await editor.getByText('页面文案',{exact:true}).click();await editor.getByLabel('关于我：介绍标签').fill('个人档案');await editor.getByLabel('关于我：动态标签').fill('学习足迹');
  await page.getByRole('button',{name:'保存网站设置',exact:true}).click();await expect(page.getByRole('status')).toContainText('配置已保存');await page.goto('/about');await expect(page.getByRole('button',{name:'个人档案',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'学习足迹',exact:true})).toBeVisible();
 }finally{await page.request.put('/api/cms/config',{headers,data:{...original,aboutIntroLabel:original.aboutIntroLabel||'自我介绍',aboutActivityLabel:original.aboutActivityLabel||'研究动态'}});}
});
test('photo wall offers grid, single and natural masonry with remembered choice',async({page})=>{
 await login(page);const headers={Origin:new URL(page.url()).origin},original=(await(await page.request.get('/api/cms/collections/albums')).json()).data;
 await page.request.put('/api/cms/collections/albums',{headers,data:[{id:'view-test',title:'展示测试',description:'',date:'2026-10-14',cover:'/images/site/lake.webp',photos:[{url:'/images/site/lake.webp',caption:'湖泊'},{url:'/images/site/river.webp',caption:'河流'}]}]});
 try{await page.goto('/photowall');await expect(page.getByRole('group',{name:'照片浏览方式'})).toHaveCount(0);await page.getByRole('heading',{name:'展示测试',exact:true}).click();
 const photos=page.getByRole('region',{name:'照片列表'});await expect(photos).toHaveAttribute('data-gallery-mode','grid');
 await page.getByRole('button',{name:'单图',exact:true}).click();await expect(photos).toHaveAttribute('data-gallery-mode','single');await expect(photos.getByRole('button',{name:/查看照片/})).toHaveCount(1);
 await page.getByRole('button',{name:'下一张照片',exact:true}).click();await expect(photos.getByText(/^2 \/ /)).toBeVisible();await page.getByRole('button',{name:'瀑布流',exact:true}).click();await expect(photos).toHaveAttribute('data-gallery-mode','masonry');
 await page.reload();await page.getByRole('heading',{name:'展示测试',exact:true}).click();await expect(page.getByRole('region',{name:'照片列表'})).toHaveAttribute('data-gallery-mode','masonry');
 await page.getByRole('button',{name:/查看照片/}).first().click();await expect(page.getByRole('dialog',{name:'照片大图'})).toBeVisible();await page.keyboard.press('ArrowRight');await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:'照片大图'})).toHaveCount(0);
 }finally{await page.request.put('/api/cms/collections/albums',{headers,data:original});}
});
test('email, Google mail and QQ resolve correctly and WeChat remains usable',async({page})=>{
 await login(page);const headers={Origin:new URL(page.url()).origin},original=(await(await page.request.get('/api/cms/config')).json()).data;
 await page.request.put('/api/cms/config',{headers,data:{social:{github:'https://github.com/Xuxu0927',gitee:'gitee.com/test',google:'mailto:owner@gmail.com',email:'owner@qq.com',qq:'1124533793',wechat:'XingHuisama'}}});
 try{await page.goto('/');
 await expect(page.getByRole('link',{name:'发送邮件',exact:true})).toHaveAttribute('href',/^mailto:/);
 await expect(page.getByRole('link',{name:'发送 Gmail 邮件',exact:true})).toHaveAttribute('href',/^mailto:/);
 await page.getByRole('button',{name:'查看 qq',exact:true}).click();await expect(page.getByRole('region',{name:'联系方式'})).toContainText('1124533793');await expect(page.getByRole('region',{name:'联系方式'}).getByRole('button',{name:'复制',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'查看 wechat',exact:true}).click();await expect(page.getByRole('region',{name:'联系方式'})).toContainText('在微信中搜索添加');
 }finally{await page.request.put('/api/cms/config',{headers,data:{social:original.social}});}
});
