import {describe,it,expect,vi} from 'vitest';
import {fullMediaUrl,relativeMediaUrl,canRecycle,type MediaItem} from '../components/admin/media/media-utils';
import {proxyCms} from '../lib/cms-proxy';
const item:MediaItem={id:'a'.repeat(32),source:'upload',url:'/uploads/example.jpg',name:'Example',width:10,height:10,size:100,categories:[],tags:[],refs:[],used:false,thumbnail:'/uploads/example.jpg'};
describe('media URLs and action restrictions',()=>{
 it('copies full URLs from a public configured origin and falls back for invalid/local values',()=>{
  expect(fullMediaUrl(item.url,'https://blog.example/path','http://localhost:3000')).toBe('https://blog.example/uploads/example.jpg');
  for(const configured of ['http://localhost:3000','http://127.0.0.1:18084','javascript:alert(1)','invalid','https://user:secret@blog.example'])expect(fullMediaUrl(item.url,configured,'https://xuhu.online')).toBe('https://xuhu.online/uploads/example.jpg');
  expect(fullMediaUrl('https://images.example/image.jpg','https://blog.example','http://localhost')).toBe('https://images.example/image.jpg');
  expect(fullMediaUrl('javascript:alert(1)','https://blog.example','http://localhost')).toBe('');
 });
 it('retains external addresses and copies relative local addresses',()=>{
  expect(relativeMediaUrl({...item,url:'https://blog.example/uploads/a.jpg?q=1#preview'})).toBe('/uploads/a.jpg?q=1#preview');
  expect(relativeMediaUrl({...item,source:'external',url:'https://external.example/a.jpg'})).toBe('https://external.example/a.jpg');
 });
 it('only allows unused active uploads to be recycled',()=>{
  expect(canRecycle(item)).toBe(true);
  for(const change of [{used:true},{source:'builtin' as const},{source:'external' as const},{recycledAt:'2026-10-14'}])expect(canRecycle({...item,...change})).toBe(false);
 });
});
it('CMS proxy permits bounded media routes and rejects arbitrary paths',async()=>{
 const mock=vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response('preview',{headers:{'content-type':'image/webp'}}));
 try{
  for(const segments of [['media'],['media','actions'],['media',item.id],['media',item.id,'preview']])expect((await proxyCms(new Request('http://localhost/api/cms/media'),segments)).status).toBe(200);
  expect((await proxyCms(new Request('http://localhost/api/cms/media'),['media','..','config'])).status).toBe(404);
  expect((await proxyCms(new Request('http://localhost/api/cms/media'),['media','uploads','file.jpg'])).status).toBe(404);
 }finally{mock.mockRestore();}
});
