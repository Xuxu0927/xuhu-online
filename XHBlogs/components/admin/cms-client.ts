export async function cmsFetch<T>(path:string,init:RequestInit={}):Promise<T>{
 const response=await fetch(`/api/cms/${path}`,{...init,headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),...init.headers},cache:'no-store'});
 const data=await response.json();
 if(!response.ok){
  const detail:unknown=data.detail;
  const messages=(Array.isArray(detail)?detail:[detail]).flatMap(item=>{
   if(typeof item==='string')return item.trim()?[item]:[];
   if(!item||typeof item!=='object'||!('msg' in item)||typeof item.msg!=='string')return [];
   const field='loc' in item&&Array.isArray(item.loc)?item.loc.filter((part:unknown)=>typeof part==='string'||typeof part==='number').filter((part:unknown)=>part!=='body').join('.') : '';
   return [field?`${field}：${item.msg}`:item.msg];
  });
  throw new Error(messages.join('；')||'操作失败，请稍后重试');
 }
 return data as T;
}
