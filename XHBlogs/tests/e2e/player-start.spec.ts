import {test,expect} from '@playwright/test';

test('dedicated page primes a single local song and calls play directly, stale rejects do not interrupt replay',async({page})=>{
 await page.addInitScript(()=>{
  Math.random=()=>.01;
  Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:false,effectiveType:'4g'}});
  let rejectOld:(reason:Error)=>void;
  let calls=0;
  HTMLMediaElement.prototype.play=function(){
   const count=++calls;
   document.body.dataset.plays=String(count);
   Object.defineProperty(this,'paused',{value:false,configurable:true});
   if(count===1)return new Promise<void>((_,reject)=>{rejectOld=reject});
   rejectOld(new Error('superseded'));
   this.dispatchEvent(new Event('playing'));
   return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause=function(){Object.defineProperty(this,'paused',{value:true,configurable:true})};
 });
 // Keep the metadata fetch pending, so a simulated network error cannot
 // trigger the native error handler while the play promise is mocked.
 await page.route('**/uploads/playback/*.mp3',async route=>{
  await new Promise(resolve=>page.once('close',resolve));
  await route.abort().catch(()=>{});
 });
 await page.goto('/music',{waitUntil:'domcontentloaded'});
 const audio=page.locator('audio');
 await expect(audio).toHaveAttribute('src',/\/uploads\/playback\/[0-9a-f]{32}\.mp3$/);
 await expect(audio).toHaveAttribute('preload','metadata');
 await expect(page.locator('body')).not.toHaveAttribute('data-plays',/./);
 const control=page.locator('.music-typography .player-action').first();
 const immediate=await control.evaluate(button=>{(button as HTMLButtonElement).click();return document.body.dataset.plays});
 expect(immediate).toBe('1');
 await expect(control).toHaveAccessibleName('暂停音乐');
 await control.click();await expect(control).toHaveAccessibleName('播放音乐');
 await control.click();await expect(control).toHaveAccessibleName('暂停音乐');
 await expect(control).toHaveAttribute('aria-busy','false');
 await expect(page.locator('body')).toHaveAttribute('data-plays','2');
});

test('no preload in data saver and no speculative audio on reading routes',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:location.pathname==='/music'}});
 });
 const requests:string[]=[];
 page.on('request',r=>{if(r.resourceType()==='media')requests.push(r.url())});
 for(const path of ['/posts','/music']){
  await page.goto(path,{waitUntil:'domcontentloaded'});
  const audio=page.locator('audio');
  await expect(audio).toHaveAttribute('preload','none');
  if(path==='/music')await page.getByRole('button',{name:'播放音乐',exact:true}).hover();
  await expect(audio).toHaveAttribute('preload','none');
 }
 expect(requests).toEqual([]);
});

test('home dates are readable, controls change slides and reduced motion keeps slides still',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/',{waitUntil:'domcontentloaded'});
 const card=page.locator('.latest-posts'),date=card.locator('.date-time');
 await expect(date).toHaveCSS('font-size','14px');
 await expect(date).toHaveCSS('font-weight','500');
 expect(await date.evaluate(el=>getComputedStyle(el).fontFamily)).toContain('Segoe UI');
 await expect(date).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await expect(page.locator('.home-player-progress > div')).toHaveCSS('font-size','13px');
 await expect(card).not.toContainText(/latest insight/i);
 const second=card.getByRole('button',{name:'切换到第 2 篇文章'});
 await second.click();
 await expect(second).toHaveAttribute('aria-pressed','true');
 await page.mouse.move(0,0);
 await page.getByRole('region',{name:'首页音乐播放器'}).getByRole('button',{name:'播放',exact:true}).focus();
 await page.waitForTimeout(5300);
 await expect(second).toHaveAttribute('aria-pressed','true');
});

test('archive controls and important dates stay readable at narrow sizes',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/timeline',{waitUntil:'domcontentloaded'});
 const archive=page.locator('.page-shell');
 const firstDate=archive.locator('.date-time').first();
 await expect(firstDate).toBeVisible();
 await expect(firstDate).toHaveCSS('font-size','13px');
 await page.getByRole('button',{name:'网格',exact:true}).click();
 await expect(archive.locator('.cyber-scrollbar')).toBeVisible();
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});
  const date=archive.locator('.cyber-scrollbar .date-time').first();
  await expect(date).toBeVisible();
  expect(await date.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(13);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.getByRole('textbox',{name:'搜索归档'}).fill('no-such-example-9347');
 await expect(page.getByText('没有找到文章',{exact:true})).toBeVisible();
});

test('music artwork fits, volume stays in place and mobile navigation clears the card',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.setViewportSize({width:1366,height:844});
 await page.goto('/music',{waitUntil:'domcontentloaded'});
 const artwork=page.locator('.player-artwork');
 const controls=page.locator('.player-controls');
 const volume=controls.getByRole('button',{name:'调节音量'});
 await expect(controls.getByRole('button',{name:'播放音乐',exact:true})).toBeEnabled();
 await expect(volume).toBeVisible();
 await expect(artwork.locator('..')).toHaveCSS('transition-duration','0s');
 for(const width of [1366,1024,768,390,320]){
  await page.setViewportSize({width,height:844});
  const box=(await artwork.boundingBox())!;
  const disc=(await artwork.locator('.disc-slot').boundingBox())!;
  const title=(await artwork.locator('h2').first().boundingBox())!;
  expect(disc.y).toBeGreaterThanOrEqual(box.y-1);
  expect(disc.y+disc.height).toBeLessThan(title.y);
  expect(Math.abs(disc.width-disc.height)).toBeLessThan(1);
  const bounds=(await controls.boundingBox())!;
  const before=(await volume.boundingBox())!;
  expect(before.x+before.width).toBeLessThanOrEqual(bounds.x+bounds.width+1);
  await volume.click();
  await expect(controls.getByRole('slider',{name:'音量'}),'volume at '+width+'px').toBeVisible();
  expect((await volume.boundingBox())!.x,'volume at '+width+'px').toEqual(before.x);
  await volume.press('Tab');
  const slider=controls.getByRole('slider',{name:'音量'});
  await expect(slider).toBeFocused();
  await slider.press('Escape');
  await expect(volume).toBeFocused();
  await expect(volume).toHaveAttribute('aria-expanded','false');
 }
 const open=page.getByRole('button',{name:'打开网站导航',exact:true});
 await expect(open).toBeVisible();
 expect((await open.boundingBox())!.y).toBeLessThan(64);
 await open.click();
 const close=page.getByRole('button',{name:'关闭网站导航'});
 await expect(close).toBeVisible();
 await close.click();
 await expect(open).toHaveAttribute('aria-expanded','false');
});
