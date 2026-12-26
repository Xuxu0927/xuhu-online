import {test,expect} from '@playwright/test';
test('fresh opening randomizes the complete playlist without interrupting later user choice',async({page})=>{
 await page.addInitScript(()=>{sessionStorage.setItem('hasSeenSplash','true');Math.random=()=>.99;});
 await page.goto('/admin/login');await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();await expect(page.getByRole('heading',{name:'网站管理',exact:true,level:1})).toBeVisible();
 const headers={Origin:new URL(page.url()).origin},original=(await(await page.request.get('/api/cms/config')).json()).data;
 const tracks=['a','b','c'].map(letter=>({id:letter,title:letter,artist:'test',url:`/uploads/${letter.repeat(32)}.mp3`,cover:''}));
 await page.request.put('/api/cms/config',{headers,data:{uploadedMusic:tracks,cloudMusicIds:['123']}});
 try{
  await page.route('**/api/music?*',route=>route.fulfill({json:[{id:'remote',name:'Remote',url:'/uploads/'+('d'.repeat(32))+'.mp3'}]}));
  await page.goto('/music');await expect(page.locator('audio')).toHaveAttribute('src',/d{32}\.mp3$/);
  await page.getByRole('button',{name:'下一首歌曲',exact:true}).click();await expect(page.locator('audio')).toHaveAttribute('src',/a{32}\.mp3$/);
  await page.getByRole('link',{name:'首页',exact:true}).click();await expect(page.locator('audio')).toHaveAttribute('src',/a{32}\.mp3$/);
  let release!:()=>void;const gate=new Promise<void>(resolve=>release=resolve);await page.unroute('**/api/music?*');await page.route('**/api/music?*',async route=>{await gate;await route.fulfill({json:[{id:'remote',name:'Remote',url:'/uploads/'+('d'.repeat(32))+'.mp3'}]});});
  await page.goto('/music');await expect(page.locator('audio')).toHaveAttribute('src',/c{32}\.mp3$/);await page.getByRole('button',{name:'下一首歌曲',exact:true}).click();await expect(page.locator('audio')).toHaveAttribute('src',/a{32}\.mp3$/);const completed=page.waitForResponse(response=>response.url().includes('/api/music?'));release();await completed;await expect(page.locator('audio')).toHaveAttribute('src',/a{32}\.mp3$/);
 }finally{await page.request.put('/api/cms/config',{headers,data:{uploadedMusic:original.uploadedMusic||[],cloudMusicIds:original.cloudMusicIds||[]}});}
});
