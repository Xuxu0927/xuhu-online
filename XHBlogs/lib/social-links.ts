export type SocialType='github'|'gitee'|'google'|'email'|'qq'|'wechat';
export function socialHref(type:SocialType,raw:string):string|null{
 const value=raw.trim();if(!value||/[\x00-\x1f\x7f]/.test(value))return null;
 if(type==='email'||type==='google'){
  const address=value.replace(/^mailto:/i,'').replace(/^https?:\/\//i,'');
  if(/^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(address))return `mailto:${address}`;
  if(type==='email')return null;
 }
 if(type==='qq')return null;
 try{
  const candidate=/^https?:\/\//i.test(value)?value:/^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(value)?`https://${value}`:'';
  const url=new URL(candidate);
  return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;
 }catch{return null;}
}
