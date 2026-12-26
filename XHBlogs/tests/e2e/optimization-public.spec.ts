import {test,expect} from '@playwright/test';
test('homepage counts series and chapter cards show centered titles only',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/series',{waitUntil:'domcontentloaded'});const cards=page.getByTestId('series-card');await expect(cards.first()).toBeVisible();const count=await cards.count(),href=await cards.first().getAttribute('href');
 await page.goto('/',{waitUntil:'domcontentloaded'});const stats=page.locator('[class~="group/stat"]');await expect(stats).toHaveCount(4);
 expect(await stats.locator('>div:last-child').allTextContents()).toEqual(['文章','专栏','说说','照片']);await expect(stats.nth(1).locator('>div:first-child')).toHaveText(String(count));
 await page.goto(href!,{waitUntil:'domcontentloaded'});const rows=page.getByTestId('series-article');await expect(rows.first()).toBeVisible();await expect(rows.locator('time,p')).toHaveCount(0);await expect(rows.first().locator('h2')).toHaveCSS('text-align','center');await expect(rows.first().locator('h2')).toHaveCSS('font-size','26px');
 await rows.first().screenshot({path:'../.backups/optimized-chapter-desktop.png'});
 await page.setViewportSize({width:390,height:844});await expect(rows.first().locator('h2')).toHaveCSS('font-size','22px');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
