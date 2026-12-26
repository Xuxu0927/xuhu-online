import {test,expect} from '@playwright/test';

test('article masonry preserves natural card heights and collapses on mobile',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/posts');
 const list=page.getByTestId('post-list'),cards=page.getByTestId('post-card');
 await expect(list).toHaveCSS('column-count','3');
 await expect(page.getByRole('link',{name:'浏览专栏',exact:true})).toHaveCount(0);
 await expect(cards.first()).toBeVisible();
 const image=cards.first().locator('.post-card-cover');
 await expect(image).toHaveCSS('position','absolute');
 const bounds=await cards.first().evaluate(node=>{const card=node.getBoundingClientRect(),cover=node.querySelector('.post-card-cover')!.getBoundingClientRect();return {height:Math.abs(card.height-cover.height),width:Math.abs(card.width-cover.width)};});
 expect(bounds.height).toBeLessThan(3);expect(bounds.width).toBeLessThan(3);
 const before=await cards.first().evaluate(node=>node.getBoundingClientRect().height);
 await cards.first().locator('.post-card-description').evaluate(node=>{
  node.textContent='自然高度验证\n'.repeat(24);
 });
 await expect.poll(()=>cards.first().evaluate(node=>node.getBoundingClientRect().height)).toBeGreaterThan(before+100);
 await page.setViewportSize({width:390,height:844});
 await expect(list).toHaveCSS('column-count','1');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('masonry hover and scroll motion respect reduced motion',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/posts');
 const card=page.getByTestId('post-card').first();
 await expect(card).toBeVisible();await card.hover();
 await expect(card).toHaveCSS('transform','none');
 await expect(card).toHaveCSS('transition-duration','0s');
 const wrappers=page.locator('.public-masonry-item');
 expect(await wrappers.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).opacity==='1'))).toBe(true);
});
