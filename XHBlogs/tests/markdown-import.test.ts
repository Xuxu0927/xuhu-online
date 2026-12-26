import {it,expect} from 'vitest';
import {parseMarkdownImport} from '../lib/markdown-import';
it('imports UTF-8 Markdown with metadata without altering formulas or code',()=>{
 const value=parseMarkdownImport('\uFEFF---\r\ntitle: 测试文章\r\ntags: [数学, 笔记]\r\ndate: 2026-10-12\r\n---\r\n\r\n$x^2$\r\n\r\n```python\r\nprint(1)\r\n```','notes.md');
 expect(value.title).toBe('测试文章');expect(value.tags).toEqual(['数学','笔记']);expect(value.date).toBe('2026-10-12');
 expect(value.content).toContain('$x^2$');expect(value.content).toContain('```python\nprint(1)\n```');
});
it('uses a heading or file name as title and reports relative image links',()=>{
 const value=parseMarkdownImport('# 我的笔记\n\n![图](images/chart.png)','notes.markdown');
 expect(value.title).toBe('我的笔记');expect(value.hasRelativeImages).toBe(true);
 expect(parseMarkdownImport('没有标题','我的笔记.md').title).toBe('我的笔记');
});
it('rejects invalid metadata and oversized files without opening partial content',()=>{
 expect(()=>parseMarkdownImport('---\ntitle: [\n---\ntext','bad.md')).toThrow();
 expect(()=>parseMarkdownImport('x'.repeat(1_000_001),'large.md')).toThrow();
 expect(()=>parseMarkdownImport('\uFFFD\u0000','binary.md')).toThrow();
});
