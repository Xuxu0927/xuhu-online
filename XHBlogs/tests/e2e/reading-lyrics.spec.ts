import {test,expect} from '@playwright/test';
test('lyrics have no blinking cursor and inline formulas follow the body size',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('hasSeenSplash','true'));
 await page.goto('/',{waitUntil:'domcontentloaded'});
 await expect(page.getByText('Cloud Music',{exact:true})).toBeVisible({timeout:20000});
 const player=page.getByRole('region',{name:'首页音乐播放器'});
 await expect(player.locator('p.text-indigo-600,p.dark\\:text-indigo-400')).toHaveCount(0);
 await expect(page.locator('.animate-cursor')).toHaveCount(0);
 await page.goto('/series/01d91349-d3d1-4f97-9609-30713186f69e/communication-principles-01',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#article-content')).toHaveCSS('font-size','20px');
 await expect(page.locator('#article-content p .katex').first()).toHaveCSS('font-size','23.2px');
 await expect(page.locator('.animate-cursor')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('#article-content')).toHaveCSS('font-size','18px');
 await expect(page.locator('#article-content p .katex').first()).toHaveCSS('font-size','20.88px');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('chapter equations can be enlarged without changing paragraphs or script proportions',async({page})=>{
 await page.setViewportSize({width:1420,height:960});
 await page.goto('/series/01d91349-d3d1-4f97-9609-30713186f69e/communication-principles-03');
 const body=page.locator('#article-content');
 const block=body.locator('.katex-display>.katex').first();
 const inline=body.locator('p .katex').first();
 const open=page.getByRole('button',{name:'打开阅读工具'});
 const tools=page.locator('#reading-tools');
 await expect(body).toHaveCSS('max-width','744px');
 await expect(block).toHaveCSS('font-size','24px');
 await expect(page.locator('.reading-bar button')).toHaveCount(1);
 await expect(page.locator('.reading-bar .reading-theme')).toBeVisible();
 await open.click();
 await expect(tools.locator('.equation-desktop')).toHaveText('24');
 await tools.getByRole('button',{name:'放大公式字号'}).click();
 await expect(block).toHaveCSS('font-size','26px');
 await expect(inline).toHaveCSS('font-size','23.7px');
 await expect(block.locator('.sizing.reset-size6.size3').first()).toHaveCSS('font-size','18.2px');
 await expect(body.locator('p').first()).toHaveCSS('font-size','20px');
 await page.reload();
 await expect(block).toHaveCSS('font-size','26px');
 await expect(tools).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 await expect(block).toHaveCSS('font-size','22px');
 await open.click();
 await tools.getByRole('button',{name:'恢复公式字号'}).click();
 await expect(block).toHaveCSS('font-size','20px');
 await expect(tools.locator('.equation-mobile')).toHaveText('20');
 await expect(inline).toHaveCSS('font-size','20.88px');
 await expect(body.locator('h3').first()).toHaveCSS('font-size','20px');
 await expect(page.locator('.katex-error')).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('chapter headings share the title color and have no leading rule in either theme',async({page})=>{
 await page.goto('/series/01d91349-d3d1-4f97-9609-30713186f69e/communication-principles-03');
 const title=page.locator('.reading-intro h1');
 const color=()=>title.evaluate(el=>getComputedStyle(el).color);
 const initial=await color();
 for(const toggle of [false,true]){
  if(toggle){
   await page.locator('.reading-theme').click();
   await expect.poll(color).not.toBe(initial);
  }
  const ink=await color();
  for(const tag of ['h2','h3']){
   const heading=page.locator('#article-content '+tag).first();
   await expect(heading).toHaveCSS('color',ink);
   await expect(heading).toHaveCSS('padding-left','0px');
   expect(await heading.evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
  }
 }
});
