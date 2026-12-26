import {it,expect} from 'vitest';
import {renderMarkdown} from '../lib/markdown';
it('delivers body images lazily with safe responsive variants after sanitization',async()=>{
 const src='/uploads/articles/post-one/'+ 'a'.repeat(32)+'-r1400.webp';
 const html=await renderMarkdown(`![note](${src})\n\n<img src="javascript:alert(1)" onerror="bad()">`);
 expect(html).toContain('loading="lazy"');expect(html).toContain('decoding="async"');expect(html).toContain('-640.webp 640w');expect(html).not.toContain('javascript:');expect(html).not.toContain('onerror');
});
