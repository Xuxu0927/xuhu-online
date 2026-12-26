'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import AuthenticatorSettings from './AuthenticatorSettings';
import {cmsFetch} from './cms-client';
import {useFeedback} from '../ToastProvider';
export default function PasswordSettings(){
 const router=useRouter(),feedback=useFeedback();
 const [username,setUsername]=useState(''),[current,setCurrent]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{cmsFetch<{username:string}>('auth/session').then(data=>setUsername(data.username)).catch(()=>{});},[]);
 async function submit(event:React.FormEvent){event.preventDefault();if(busy)return;if(password!==confirm){feedback('两次输入的新密码不一致','error');return;}setBusy(true);try{await cmsFetch('auth/password',{method:'POST',body:JSON.stringify({currentPassword:current,newUsername:username.trim(),...(password?{newPassword:password}:{})})});setCurrent('');setPassword('');setConfirm('');feedback('账号已更新，请重新登录');router.replace('/admin/login');}catch(error){feedback(error instanceof Error?error.message:'修改失败','error');}finally{setBusy(false);}}
 return <><form onSubmit={submit} className="border-t mt-8 pt-6 space-y-3"><h2 className="font-bold">管理员账号</h2><fieldset disabled={busy} className="space-y-3"><label className="block">用户名<input autoComplete="username" maxLength={100} value={username} onChange={e=>setUsername(e.target.value)} className="admin-input" required/></label><label className="block">当前密码<input type="password" autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)} className="admin-input" required/></label><label className="block">新密码（留空保留，至少 12 位）<input type="password" minLength={12} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} className="admin-input"/></label><label className="block">确认新密码<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} className="admin-input" required={!!password}/></label><button className="admin-secondary">{busy?'保存中…':'保存并重新登录'}</button></fieldset></form><AuthenticatorSettings/></>;
}
