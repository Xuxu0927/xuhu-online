import {it,expect} from 'vitest';
import {inspectDirectory,rewriteDirectoryImages} from '../lib/markdown-import';
function local(path:string,body=''){
 const bytes=new TextEncoder().encode(body);
 return {name:path.split('/').pop(),webkitRelativePath:path,size:bytes.length,arrayBuffer:async()=>bytes.buffer} as File;
}
it('imports only referenced images and preserves fenced examples and external URLs',async()=>{
 const body=['---','title: 通信原理','cover: ../图/yi%201.png','---','![图](<../图/yi 1.png> "主图")','![图][ref]','','[ref]: ../图/yi%201.png','','![外链](https://example.com/x.png)','~~~md','![示例](missing.png)','~~~','\x60![虚拟](code.png)\x60'].join('\n');
 const [row]=await inspectDirectory([local('book/notes/ch1.md',body),local('book/图/yi 1.png'),local('book/图/no.png')],['通信原理']);
 expect(row.duplicate).toBe(true);expect(row.images.size).toBe(1);expect(row.missing).toEqual([]);
 let uploads=0;
 const result=await rewriteDirectoryImages(row,async()=>{uploads++;return '/uploads/1.png'});
 expect(uploads).toBe(1);expect(result.cover).toBe('/uploads/1.png');
 expect(result.content).toContain('![图](/uploads/1.png "主图")');
 expect(result.content).toContain('[ref]: /uploads/1.png');
 expect(result.content).toContain('![外链](https://example.com/x.png)');
 expect(result.content).toContain('![示例](missing.png)');
 expect(result.content).toContain('![虚拟](code.png)');
});
it('checks duplicate titles, missing assets and invalid math before writing',async()=>{
 const notes=await inspectDirectory([local('book/10.md','# 重复'),local('book/2.md','# 重复\n\n![图](no.png)\n\n$\\notDefined{a}$')],[]);
 expect(notes[0].path).toBe('book/2.md');expect(notes[0].missing).toEqual(['no.png']);expect(notes[0].warnings).toHaveLength(1);
 expect(notes[1].duplicate).toBe(true);
});
