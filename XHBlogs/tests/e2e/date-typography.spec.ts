import {test,expect} from '@playwright/test';
test('public date labels have transparent backgrounds and readable sans figures',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 for(const path of ['/about','/posts','/timeline']){
  await page.goto(path,{waitUntil:'domcontentloaded'});
  const labels=page.locator('.date-time');await expect(labels.first()).toBeAttached();
  for(const label of await labels.all()){
   await expect(label).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   expect(await label.evaluate(node=>getComputedStyle(node).fontFamily)).toContain('Segoe UI');
   await expect(label).toHaveCSS('font-variant-numeric','tabular-nums');
  }
 }
});
