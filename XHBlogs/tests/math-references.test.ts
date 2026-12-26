import {it,expect} from 'vitest';
import {renderMarkdown} from '../lib/markdown';
it('numbers labeled equations and resolves forward references outside and inside math',async()=>{
 const html=await renderMarkdown(String.raw`参见公式 \eqref{energy}，编号 \ref{energy}。

$$
E=mc^2 \label{energy}
$$

$x=\ref{energy}$`);
 expect(html).not.toContain('katex-error');expect(html).not.toContain('\\label');expect(html).not.toContain('\\ref');expect(html).toContain('(1)');expect(html).toContain('href="#user-content-equation-1"');expect(html).toContain('id="user-content-equation-1"');
});
it('preserves code samples, unknown references and per-document numbering',async()=>{
 const html=await renderMarkdown('`\\ref{energy}`\n\n未定义 \\ref{missing}\n\n$$x=1\\label{one}$$');
 expect(html).toContain('<code>\\ref{energy}</code>');expect(html).toContain('??');expect(html).not.toContain('katex-error');
 const second=await renderMarkdown('$$y=2\\label{two}$$\n\n公式 \\eqref{two}');expect(second).toContain('(1)');
});
