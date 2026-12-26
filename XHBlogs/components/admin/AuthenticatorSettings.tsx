'use client';
import {useEffect,useState} from 'react';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
export default function AuthenticatorSettings(){
 const feedback=useFeedback();
 const [enabled,setEnabled]=useState(false),[password,setPassword]=useState(''),[code,setCode]=useState(''),[secret,setSecret]=useState(''),[codes,setCodes]=useState<string[]>([]),[busy,setBusy]=useState(false);
 useEffect(()=>{cmsFetch<{totpEnabled:boolean}>('auth/session').then(data=>setEnabled(data.totpEnabled)).catch(()=>{});},[]);
 async function act(action:'enroll'|'confirm'|'disable'){
  if(busy)return;setBusy(true);
  try{
   const result=await cmsFetch<{secret?:string;recoveryCodes?:string[]}>(`auth/totp/${action}`,{method:'POST',body:JSON.stringify({currentPassword:password,code})});
   setPassword('');setCode('');
   if(action==='enroll'){setSecret(result.secret||'');feedback('请在验证器中添加密钥，再输入动态验证码确认');}
   else if(action==='confirm'){setSecret('');setEnabled(true);setCodes(result.recoveryCodes||[]);feedback('已启用，请保存恢复码并重新登录');}
   else {setSecret('');setEnabled(false);feedback('已关闭，请重新登录');window.location.assign('/admin/login');}
  }catch(error){feedback(error instanceof Error?error.message:'操作失败','error');}finally{setBusy(false);}
 }
 return <section className="border-t mt-8 pt-6 space-y-3"><h2 className="font-bold">验证器双重验证（可选）</h2><p className="text-sm">{enabled?'已启用':'未启用'}。使用支持 TOTP 的验证器；仅在确认动态验证码后启用。</p>{codes.length>0?<div className="space-y-3"><p>请立即离线保存以下恢复码，每个只能使用一次。遗失手机时可用恢复码登录；这些代码仅显示一次。</p><pre className="whitespace-pre-wrap select-all">{codes.join('\n')}</pre><a className="admin-secondary" href="/admin/login">已保存，重新登录</a></div>:<fieldset disabled={busy} className="space-y-3">{!secret&&<label className="block">当前密码<input className="admin-input" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>}{secret&&<><p>在验证器中手动添加账户 Xuhu，输入此密钥（10 分钟内有效）：</p><code className="block break-all select-all">{secret}</code><p>若取消，直接离开本页即可，账号不会启用双重验证。</p></>}{(enabled||secret)&&<label className="block">{enabled?'动态验证码或恢复码':'验证器的 6 位动态验证码'}<input className="admin-input" autoComplete="one-time-code" maxLength={128} value={code} onChange={e=>setCode(e.target.value.trim())}/></label>}<button type="button" className="admin-secondary" disabled={busy||(!secret&&!password)||((enabled||!!secret)&&!code)} onClick={()=>act(enabled?'disable':secret?'confirm':'enroll')}>{busy?'处理中…':enabled?'关闭双重验证':secret?'确认启用':'开始设置验证器'}</button></fieldset>}</section>;
}
