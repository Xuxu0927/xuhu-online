import { it,expect } from 'vitest';
import { renderMarkdown } from '../lib/markdown';
import fs from 'node:fs';
import path from 'node:path';
it('cleans scripts and dangerous urls while preserving article formatting',async()=>{
 const html=await renderMarkdown('# Heading\n\n> Quote\n\n[link](https://example.com)\n\n<script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">bad</a>\n\n```python\nprint(1)\n```\n\n$x^2$');
 expect(html).not.toContain('<script');
 expect(html).not.toContain('onerror');
 expect(html).not.toContain('javascript:');
 expect(html).toContain('<blockquote>');
 expect(html).toContain('katex');
 expect(html).toContain('print');
});
it('uses matching KaTeX styles for fractions and small scripts',async()=>{
 const html=await renderMarkdown('$x^2 + a_i + \\frac{a}{b} + \\sqrt{x^2+y^2} + \\vec{F}$\n\n$$\n\\begin{pmatrix}a & b\\\\c & d\\end{pmatrix}\n$$');
 const css=fs.readFileSync(path.resolve('node_modules/katex/dist/katex.css'),'utf8');
 const sizing=html.match(/class="([\w-]+) reset-size6 size3/);
 expect(sizing).not.toBeNull();
 expect(css).toContain(`.katex .${sizing![1]}.reset-size6.size3`);
 expect(html).not.toContain('katex-error');
 expect(html).toContain('katex-display');
 expect(html).toContain('sqrt');
});
