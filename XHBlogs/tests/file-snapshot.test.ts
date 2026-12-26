import {it,expect} from 'vitest';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {readTextSnapshot} from '../lib/file-snapshot';
it('observes replacement, in-place edits and deletion without stale fallback',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'snapshot-')),file=path.join(root,'value');
 try{fs.writeFileSync(file,'first');expect(readTextSnapshot(file)).toBe('first');fs.writeFileSync(file+'.tmp','other');fs.renameSync(file+'.tmp',file);expect(readTextSnapshot(file)).toBe('other');fs.writeFileSync(file,'latest-longer');expect(readTextSnapshot(file)).toBe('latest-longer');fs.unlinkSync(file);expect(()=>readTextSnapshot(file)).toThrow();}finally{fs.rmSync(root,{recursive:true,force:true});}
});
