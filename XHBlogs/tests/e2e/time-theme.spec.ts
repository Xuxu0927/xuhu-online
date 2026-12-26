import {test,expect} from '@playwright/test';
for(const [time,dark] of [['06:59:00',true],['07:00:00',false],['18:59:00',false],['19:00:00',true]] as const){
 test(`automatic theme at ${time}`,async({page})=>{
  await page.clock.install({time:new Date(`2026-10-24T${time}`)});
  await page.addInitScript(()=>{sessionStorage.setItem('hasSeenSplash','true');localStorage.setItem('blog-theme','light');});
  await page.goto('/posts');
  await expect(page.getByTestId('post-card').first()).toBeVisible();
  await expect.poll(()=>page.locator('html').evaluate(node=>node.classList.contains('dark'))).toBe(dark);
 });
}
test('theme changes while the website stays open',async({page})=>{
 await page.clock.install({time:new Date('2026-10-24T18:59:50')});
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/posts');await expect(page.getByTestId('post-card').first()).toBeVisible();
 await expect(page.locator('html')).not.toHaveClass(/dark/);
 await page.clock.fastForward(60000);
 await expect(page.locator('html')).toHaveClass(/dark/);
});
