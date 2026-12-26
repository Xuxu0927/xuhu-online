import {expect,it} from 'vitest';
import {resolveSeries,seriesPosition} from '../lib/series-view';
const posts=[{slug:'one',title:'第一章',date:'',description:'',cover:'',tags:[]},{slug:'two',title:'第二章',date:'',description:'',cover:'',tags:[]}];
it('uses the selected article order and omits deleted articles',()=>{
 const result=resolveSeries([{id:'study',title:'专栏',description:'',cover:'',articleIds:['two','deleted','one']}],posts);
 expect(result[0].posts.map(post=>post.slug)).toEqual(['two','one']);
 expect(seriesPosition(result[0],'one')).toMatchObject({index:1,previous:{slug:'two'},next:null});
});
it('supports the same article in different series without changing article URLs',()=>{
 const result=resolveSeries([{id:'a',title:'A',articleIds:['one','two']},{id:'b',title:'B',articleIds:['two','one']}],posts);
 expect(seriesPosition(result[0],'one')).toMatchObject({previous:null,next:{slug:'two'}});
 expect(seriesPosition(result[1],'one')).toMatchObject({previous:{slug:'two'},next:null});
 expect(seriesPosition(result[0],'missing')).toBeNull();
});
