import {test,expect,type Page} from '@playwright/test';
const names:Record<string,string>={default:'默认字体','source-han':'思源黑体',system:'系统黑体',song:'宋体',kai:'楷体'};
async function openTools(page:Page){if(await page.getByRole('button',{name:'打开阅读工具',exact:true}).count())await page.getByRole('button',{name:'打开阅读工具',exact:true}).click();}
async function cycleFont(page:Page,value:string){await openTools(page);const button=page.getByRole('button',{name:/切换网站字体/});for(let i=0;i<5;i++){if((await button.innerText()).includes(names[value]))return;await button.click();}await expect(button).toContainText(names[value]);}


test('admin default font applies until a visitor selects a personal override',async({page})=>{
 const base=process.env.E2E_BASE_URL||'http://localhost:18085';if(base!=='http://localhost:18085')throw Error('Isolated content only');
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'后台导航'})).toBeVisible();
 const original=(await(await page.request.get('/api/cms/config')).json()).data,headers={Origin:base};
 try{
  await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'网站设置',exact:true}).click();
  await page.getByText('图片与外观',{exact:true}).click();await page.getByLabel('默认网站字体',{exact:true}).selectOption('kai');
  await page.getByRole('button',{name:'保存网站设置',exact:true}).click();await expect(page.getByRole('status')).toContainText('配置已保存');
  await page.goto('/');await openTools(page);await expect(page.locator('html')).toHaveAttribute('data-site-font','kai');
  await cycleFont(page,'song');
  await page.request.put('/api/cms/config',{headers,data:{defaultFont:'system'}});await page.reload();await openTools(page);await expect(page.locator('html')).toHaveAttribute('data-site-font','song');
  await cycleFont(page,'default');await expect(page.locator('html')).toHaveAttribute('data-site-font','system');
 }finally{await page.request.put('/api/cms/config',{headers,data:{defaultFont:original.defaultFont||'source-han'}});}
});

test('reading tools font choice persists through reload and navigation',async({page})=>{
 await page.goto('/');await openTools(page);
 const selector=page.getByRole('button',{name:/切换网站字体/});
 await expect(selector).toContainText(names['default']);
 await cycleFont(page,'song');
 await expect(page.locator('html')).toHaveAttribute('data-site-font','song');
 expect(await page.evaluate(()=>localStorage.getItem('blog-font'))).toBe('song');
 await page.reload();await openTools(page);
 await expect(page.getByRole('button',{name:/切换网站字体/})).toContainText(names['song']);
 await page.goto('/posts');
 await expect(page.locator('html')).toHaveAttribute('data-site-font','song');
 const family=await page.locator('body').evaluate(node=>getComputedStyle(node).fontFamily);
 expect(family).toContain('XH Interface Latin');
 expect(family).toContain('SimSun');
 const reading=page.locator('[data-reading-font],.reading-font,.article-content').first();
 if(await reading.count())expect(await reading.evaluate(node=>getComputedStyle(node).fontFamily)).not.toContain('XH Interface Latin');
 await page.goto('/');await openTools(page);
 await cycleFont(page,'default');
 expect(await page.evaluate(()=>localStorage.getItem('blog-font'))).toBeNull();
 await page.reload();await openTools(page);
 await expect(page.getByRole('button',{name:/切换网站字体/})).toContainText(names['default']);
});

test('invalid saved font falls back to the bundled reading font',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('blog-font','missing-font'));
 await page.goto('/');await openTools(page);
 await expect(page.getByRole('button',{name:/切换网站字体/})).toContainText(names['default']);
 await expect(page.locator('html')).toHaveAttribute('data-site-font',/source-han|system|song|kai/);
});

test('font choice remains usable when browser storage is blocked',async({page})=>{
 await page.addInitScript(()=>{
  const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
  Storage.prototype.getItem=function(key){if(key==='blog-font')throw new DOMException('Storage disabled','SecurityError');return get.call(this,key);};
  Storage.prototype.setItem=function(key,value){if(key==='blog-font')throw new DOMException('Storage disabled','SecurityError');set.call(this,key,value);};
 });
 await page.goto('/');await openTools(page);
 const selector=page.getByRole('button',{name:/切换网站字体/});
 await cycleFont(page,'kai');
 await expect(selector).toContainText(names['kai']);
 await expect(page.locator('html')).toHaveAttribute('data-site-font','kai');
});
