import {test,expect} from '@playwright/test';
test('footer and player stay compact across screen sizes',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/');
 const player=page.getByRole('region',{name:'首页音乐播放器'}),footer=page.locator('.site-footer');
 await expect(player.getByRole('slider',{name:'播放进度'})).toBeVisible({timeout:20000});
 await expect(player.getByRole('button',{name:'上一首'})).toBeVisible();
 await expect(player.getByRole('button',{name:'下一首'})).toBeVisible();
 await player.getByRole('button',{name:'下一首'}).click();await expect(page).toHaveURL(/\/$/);
 await expect(footer.locator('select')).toHaveCount(0);
 await expect(footer.getByRole('button',{name:/切换网站字体/})).toHaveCount(0);await page.getByRole('button',{name:'打开阅读工具',exact:true}).click();const font=page.getByRole('region',{name:'阅读工具',exact:true}).getByRole('button',{name:/切换网站字体/});
 const box=await font.boundingBox();expect(box!.width).toBeLessThan(250);expect(box!.height).toBeLessThan(44);
 await footer.screenshot({path:'../.backups/footer-desktop.png'});
 await player.screenshot({path:'../.backups/player-desktop.png'});
 await page.setViewportSize({width:390,height:844});await font.scrollIntoViewIfNeeded();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await footer.screenshot({path:'../.backups/footer-mobile.png'});
 await player.screenshot({path:'../.backups/player-mobile.png'});
});
