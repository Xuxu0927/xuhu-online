import {test,expect} from '@playwright/test';
test('previous pending work migrates to a draft before the old queue is cleared',async({page})=>{
 const id=`migration-${Date.now()}`;
 await page.goto('/admin/login');
 await page.evaluate(({id})=>localStorage.setItem('xh-publish-queue',JSON.stringify([{operationId:'legacy-operation',kind:'publish',resourceId:id,payload:{id,type:'post',title:'原待发布内容验证',content:'原内容保留',date:new Date().toISOString(),description:'',tags:[],cover:'',mood:'',commentsEnabled:true}}])),{id});
 await page.getByLabel('用户名').fill('test-admin');await page.getByLabel('密码').fill('local-e2e-password-123');await page.getByRole('button',{name:'登录',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('原待发布内容已转存到草稿箱');
 expect(await page.evaluate(()=>localStorage.getItem('xh-publish-queue'))).toBeNull();
 await page.getByRole('navigation',{name:'后台导航'}).getByRole('button',{name:'草稿箱',exact:true}).click();await expect(page.getByText('原待发布内容验证',{exact:true})).toBeVisible();
 const base=process.env.E2E_BASE_URL||'http://localhost:18085';await page.request.delete(`/api/cms/drafts/${id}?type=post`,{headers:{Origin:base}});
});
