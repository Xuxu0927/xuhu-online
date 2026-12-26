import {test,expect} from '@playwright/test';

test('chapter index opens immediately, loads nearby previews once and keeps original anchors',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 const results=await (await page.request.get('/api/search?q='+encodeURIComponent('各态历经性'))).json();
 const result=results.find((item:{section:string})=>item.section==='各态历经性');
 await page.goto(result.href.split('#')[0],{waitUntil:'domcontentloaded'});
 const index=page.locator('.formula-index'),summary=index.locator('summary');
 const list=index.locator('ol'),links=list.locator('li > a'),previews=list.locator('.formula-sample .katex');
 await expect(summary).toBeVisible();
 const count=await links.count();
 expect(count).toBeGreaterThan(8);
 // The very first preview must already exist during the native click.
 const immediate=await summary.evaluate(el=>{
  (el as HTMLElement).click();
  return !!el.parentElement?.querySelector('ol li:first-child .formula-sample .katex');
 });
 expect(immediate).toBe(true);
 await expect(previews.first()).toBeVisible();
 await expect(list).toHaveCSS('animation-name','none');
 expect(await previews.count()).toBeLessThan(count);
 const first=await previews.first().elementHandle();
 await summary.press('Enter');
 await expect(list).toBeHidden();
 await summary.press('Space');
 await expect(list).toBeVisible();
 expect(await previews.first().evaluate((node,prev)=>node===prev,first)).toBe(true);
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight});
 await expect(list.locator('li:last-child .formula-sample .katex')).toBeVisible();
 await expect(index.locator('.formula-sample [id],.formula-sample [tabindex]')).toHaveCount(0);
 expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 const href=await links.last().getAttribute('href');
 expect(href).toBeTruthy();
 await links.last().click();
 await expect.poll(()=>page.evaluate(()=>location.hash)).toBe(href);
 expect(await page.evaluate(()=>!!document.getElementById('article-content')?.contains(
  document.getElementById(decodeURIComponent(location.hash.slice(1)))
 ))).toBe(true);
});
