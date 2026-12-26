export class CmsError extends Error {
 constructor(message:string,readonly status:number){super(message)}
}
export async function cmsFetch<T>(path:string,init:RequestInit={}):Promise<T>{
 const response=await fetch(`/api/cms/${path}`,{...init,headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),...init.headers},cache:'no-store'});
 const data=await response.json().catch(()=>null);
 if(data===null)throw new CmsError('内容服务暂时不可用，请重试。',response.status);
 if(!response.ok){
  const detail:unknown=data.detail;
  const messages=(Array.isArray(detail)?detail:[detail]).flatMap(item=>{
   if(typeof item==='string')return item.trim()?[item]:[];
   if(!item||typeof item!=='object'||!('msg' in item)||typeof item.msg!=='string')return [];
   const field='loc' in item&&Array.isArray(item.loc)?item.loc.filter((part:unknown)=>typeof part==='string'||typeof part==='number').filter((part:unknown)=>part!=='body').join('.') : '';
   return [field?`${field}：${item.msg}`:item.msg];
  });
  throw new CmsError(messages.join('；')||'操作失败，请稍后重试',response.status);
 }
 return data as T;
}
