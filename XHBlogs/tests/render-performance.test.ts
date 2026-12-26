import {it,expect} from 'vitest';
import {renderMarkdown} from '../lib/markdown';
import {markdownRenderCache} from '../lib/render-cache';
it('reuses formula rendering and observes edited content',async()=>{
 const text=Array.from({length:100},(_,i)=>`## 公式 ${i}\n\n$$\\int_0^1 x^2 dx = \\frac{1}{3}$$\n\n`).join('');
 markdownRenderCache.clear();const start=performance.now(),cold=await renderMarkdown(text),coldMs=performance.now()-start;
 const warmStart=performance.now(),warm=await renderMarkdown(text),warmMs=performance.now()-warmStart;
 expect(cold).toContain('katex');expect(warm).toBe(cold);expect(await renderMarkdown(text+'\n已修改')).toContain('已修改');
 console.log(JSON.stringify({renderColdMs:Math.round(coldMs),renderWarmMs:Math.round(warmMs*100)/100}));
});
