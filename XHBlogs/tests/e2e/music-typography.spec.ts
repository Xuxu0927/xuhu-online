import {test,expect} from '@playwright/test';
test('music uses a clean sans and decorative copy is absent',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/',{waitUntil:'domcontentloaded'});
 const player=page.getByRole('region',{name:'首页音乐播放器'});
 await expect(player.locator('h3')).toBeVisible({timeout:20000});
 const family=await player.locator('h3').evaluate(node=>getComputedStyle(node).fontFamily);
 expect(family).toContain('Segoe UI');expect(family).not.toContain('XH Interface Latin');
 await expect(player.locator('h3')).toHaveCSS('font-weight','600');
 await expect(page.locator('.site-footer')).not.toContainText('把学习写成文字');
 for(const text of ['流萤飞舞的深空','落樱漫舞的清晨','正在捕获灵魂旋律'])await expect(page.getByText(text,{exact:false})).toHaveCount(0);
 await page.goto('/music',{waitUntil:'domcontentloaded'});
 const music=page.locator('.page-shell.music-typography');await expect(music).toBeVisible();
 expect(await music.evaluate(node=>getComputedStyle(node).fontFamily)).toContain('Segoe UI');
 await expect(music).not.toContainText('听着这首歌，你想到了什么');
 const lyric=music.locator('.lyric-mask-container p').first();
 if(await lyric.count())await expect(lyric).toHaveCSS('font-weight','700');
 await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await music.screenshot({path:'../.backups/music-sans-mobile.png',animations:'disabled'});
});

