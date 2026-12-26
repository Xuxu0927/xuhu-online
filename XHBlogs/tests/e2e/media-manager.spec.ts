import {test,expect} from '@playwright/test';
test('gallery filters, safe selection, copy, metadata, recycle and restore',async({page})=>{
 const first={id:'a'.repeat(32),source:'upload',url:'/uploads/gallery-unused.png',name:'Gallery unused',width:8,height:8,size:100,categories:['unused'],tags:[],refs:[],used:false,thumbnail:'/uploads/gallery-unused.png'};
 const used={...first,id:'b'.repeat(32),name:'Gallery used',url:'/uploads/gallery-used.png',categories:['articles'],used:true,refs:[{category:'articles',id:'article-test',section:'articles',label:'Referenced article'}]};
 let items=[first,used,...Array.from({length:23},(_,index)=>({...first,id:(index+1).toString(16).padStart(32,'0'),name:`Extra ${index}`,url:`/uploads/extra-${index}.png`}))],trash:typeof items=[];
 await page.addInitScript(()=>{Object.defineProperty(document,'execCommand',{configurable:true,value:(command:string)=>{if(command==='copy')(window as unknown as {copied:string}).copied=(document.activeElement as HTMLTextAreaElement).value;return true;}});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(value:string)=>{(window as unknown as {copied:string}).copied=value;}}});});
 await page.route('**/api/cms/**',async route=>{
  const url=new URL(route.request().url()),path=url.pathname.replace('/api/cms/',''),method=route.request().method();
  if(path.endsWith('/preview'))return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII=','base64')});
  let response:unknown={success:true,data:[]};
  if(path==='auth/session')response={success:true};
  if(path==='articles')response={success:true,data:[{id:'article-test',type:'post',title:'Referenced article',content:'Referenced body',date:'2026-10-14T00:00:00Z',tags:[],cover:used.url}]};
  if(path==='media'){
   let data=url.searchParams.get('view')==='trash'?trash:items;const query=url.searchParams.get('q')||'',category=url.searchParams.get('category');
   data=data.filter(item=>(item.name.includes(query)||item.url.includes(query))&&(!category||category==='all'||item.categories.includes(category)));
   const pageNumber=Number(url.searchParams.get('page')||1);response={success:true,data:data.slice((pageNumber-1)*24,pageNumber*24),total:data.length,page:pageNumber,pageSize:24,categories:{all:items.length,unused:items.filter(item=>!item.used).length,articles:1}};
  }
  if(path.startsWith('media/')&&method==='PATCH'){
   const patch=route.request().postDataJSON();items=items.map(item=>item.id===path.split('/')[1]?{...item,...patch}:item);response={success:true};
  }
  if(path==='media/actions'){
   const {action,ids}=route.request().postDataJSON() as {action:string;ids:string[]};
   if(action==='recycle'){trash.push(...items.filter(item=>ids.includes(item.id)).map(item=>({...item,recycledAt:'2026-10-14'})));items=items.filter(item=>!ids.includes(item.id));}
   if(action==='restore'){items.push(...trash.filter(item=>ids.includes(item.id)).map(item=>({...item,recycledAt:undefined})));trash=trash.filter(item=>!ids.includes(item.id));}
   if(action==='purge')trash=trash.filter(item=>!ids.includes(item.id));
   response={success:true,results:ids.map(id=>({id,success:true,message:'done'}))};
  }
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)});
 });
 await page.goto('/admin');await page.getByRole('button',{name:'图库管理',exact:true}).click();
 await expect(page.getByText('第 1 / 2 页 · 每页 24 张')).toBeVisible();
 await page.getByRole('button',{name:'下一页',exact:true}).click();await expect(page.getByText('第 2 / 2 页 · 每页 24 张')).toBeVisible();
 await page.getByLabel('搜索图片文件名或 URL').fill('gallery-');await expect(page.getByText('第 1 / 1 页 · 每页 24 张')).toBeVisible();
 await page.getByLabel('选择当前页所有图片').check();await expect(page.getByRole('button',{name:'回收未使用上传文件（1）',exact:true})).toBeEnabled();
 const card=page.getByRole('article',{name:'图片 Gallery unused',exact:true});await card.locator('summary').click();
 await card.getByRole('button',{name:'复制完整 URL',exact:true}).click();expect(await page.evaluate(()=>(window as unknown as {copied:string}).copied)).toMatch(/^https?:\/\/.+\/uploads\/gallery-unused\.png$/);
 await card.getByLabel('显示名称').fill('Renamed');await card.getByLabel('标签（逗号分隔）').fill('旅行, 风景');await card.getByRole('button',{name:'保存图片信息',exact:true}).click();await expect(page.getByRole('status')).toContainText('图片信息已保存');
  page.on('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'回收未使用上传文件（1）',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'已完成 1 项操作'})).toBeVisible();
 await page.getByRole('button',{name:'回收站',exact:true}).click();await expect(page.getByRole('article',{name:'图片 Renamed',exact:true})).toBeVisible();
 await page.getByLabel('选择 Renamed',{exact:true}).check();await page.getByRole('button',{name:'恢复所选',exact:true}).click();await expect(page.getByText('回收站中没有图片')).toBeVisible();
 await page.getByRole('button',{name:'图片库',exact:true}).click();await page.getByLabel('搜索图片文件名或 URL').fill('gallery-used');
 const referenced=page.getByRole('article',{name:'图片 Gallery used',exact:true});await referenced.locator('summary').click();await expect(referenced.getByRole('button',{name:'移入回收站',exact:true})).toHaveCount(0);await referenced.getByRole('button',{name:'编辑引用：Referenced article',exact:true}).click();await expect(page.getByLabel('标题',{exact:true})).toHaveValue('Referenced article');
});
