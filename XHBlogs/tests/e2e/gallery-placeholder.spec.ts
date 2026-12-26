import {test,expect} from '@playwright/test';
import manifest from '../../data/media-builtins.json';
test('masonry reserves natural photo height while image requests are pending',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.getByRole('heading',{name:'网站管理',exact:true,level:1})).toBeVisible();
 const headers={Origin:new URL(page.url()).origin},original=(await(await page.request.get('/api/cms/collections/albums')).json()).data;
 const originals=manifest.filter(item=>item.url.startsWith('/images/backgrounds/')).slice(0,3);const photos=Array.from({length:48},(_,index)=>({url:originals[index%3].url,caption:`占位照片 ${index+1}`}));
 let release!:()=>void;const pending=new Promise<void>(resolve=>release=resolve);
 try{
  await page.request.put('/api/cms/collections/albums',{headers,data:[{id:'placeholders',title:'高度占位测试',description:'',date:'2026-10-14',cover:'',photos}]});
  await page.route('**/images/backgrounds/scenery-*',async route=>{await pending;await route.continue();});await page.goto('/photowall',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'高度占位测试',exact:true}).click();await page.getByRole('button',{name:'瀑布流',exact:true}).click();
  const images=page.locator('.gallery-photo-masonry img');await expect(images).toHaveCount(48);expect(await images.evaluateAll(items=>items.every(item=>item.getBoundingClientRect().height>80))).toBe(true);
 }finally{release();await page.request.put('/api/cms/collections/albums',{headers,data:original});}
});
