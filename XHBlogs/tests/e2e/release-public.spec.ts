import {test,expect} from '@playwright/test';

test('photo URLs open independently and back restores the album',async({page})=>{
 await page.goto('/photowall');
 await expect(page.getByRole('group',{name:'照片浏览方式'})).toHaveCount(0);
 await page.locator('a[href*="?album=backgrounds"]').first().click();
 await page.locator('.gallery-photo-button').nth(2).click();
 await expect(page.getByRole('dialog',{name:'照片大图'})).toBeVisible();
 const url=page.url();
 expect(url).toContain('photo=');
 await page.goBack();
 await expect(page.getByRole('dialog',{name:'照片大图'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'复制相册链接'})).toBeVisible();
 await page.goBack();
 await expect(page.locator('a[href*="?album=backgrounds"]').first()).toBeVisible();
 await page.goto(url);
 await expect(page.getByRole('dialog',{name:'照片大图'})).toBeVisible();
});

test('search opens the actual chapter heading and the formula index is accessible',async({page})=>{
 const results=await (await page.request.get('/api/search?q='+encodeURIComponent('各态历经性'))).json();
 const item=results.find((r:{section:string})=>r.section==='各态历经性');
 expect(decodeURIComponent(item.href)).toContain('communication-principles-03#各态历经性');
 await page.goto(item.href);
 await expect(page.locator('[id="各态历经性"]')).toBeVisible();
 await page.locator('.formula-index summary').click();
 await expect(page.locator('.formula-index .katex').first()).toBeVisible();
});
