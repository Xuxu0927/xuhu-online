import {afterEach,expect,it,vi} from 'vitest';
import {cmsFetch} from '../components/admin/cms-client';
import {momentPayload} from '../lib/moment-payload';

afterEach(()=>vi.unstubAllGlobals());
it('submits only editable moment fields, excluding metadata returned by the API',()=>{
 const loaded={id:'moment-example',type:'moment',date:'2026-10-14',content:'修改说说',location:'北京',images:['/images/test.jpg'],legacy:'value'};
 expect(momentPayload(loaded)).toEqual({id:loaded.id,date:loaded.date,content:loaded.content,location:loaded.location,images:loaded.images});
});
it('shows validation fields and messages rather than coercing objects',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({detail:[{loc:['body','type'],msg:'Extra inputs are not permitted',type:'extra_forbidden'}]}),{status:422})));
 await expect(cmsFetch('moments')).rejects.toThrow('type：Extra inputs are not permitted');
});
it('retains plain API errors and uses a readable fallback for unknown objects',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({detail:'Untrusted request origin'}),{status:403})).mockResolvedValueOnce(new Response(JSON.stringify({detail:{unexpected:true}}),{status:500})));
 await expect(cmsFetch('moments')).rejects.toThrow('Untrusted request origin');
 await expect(cmsFetch('moments')).rejects.toThrow('操作失败');
});
