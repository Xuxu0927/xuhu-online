import {test,expect} from '@playwright/test';
for(const route of ['/','/series','/timeline','/posts','/moments','/photowall','/projects','/friends','/music','/about']){
 test('public '+route,async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const response=await page.goto(route,{waitUntil:'domcontentloaded'});expect(response?.status()).toBe(200);
  await page.waitForTimeout(3000);
  await expect(page.locator('body')).toBeVisible();
  expect(errors).toEqual([]);
 });
}
