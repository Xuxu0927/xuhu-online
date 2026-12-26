'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {useSiteConfig} from './SiteConfigProvider';
import {useTheme} from './ThemeProvider';
import {commentsAllowed} from '@/lib/comment-policy';
export default function Comments({thread,commentsEnabled=true}:{thread?:string;commentsEnabled?:boolean}){
 const {giscusConfig:config,commentPages}=useSiteConfig(),{isDark}=useTheme(),pathname=usePathname();
 const frame=useRef<HTMLIFrameElement>(null),[height,setHeight]=useState(320),[session,setSession]=useState(''),[origin,setOrigin]=useState(''),[error,setError]=useState('');
 const initialTheme=useRef(isDark?'catppuccin_mocha':'catppuccin_latte');
 const updateTheme=()=>frame.current?.contentWindow?.postMessage({giscus:{setConfig:{theme:isDark?'catppuccin_mocha':'catppuccin_latte'}}},'https://giscus.app');
 useEffect(()=>{frame.current?.contentWindow?.postMessage({giscus:{setConfig:{theme:isDark?'catppuccin_mocha':'catppuccin_latte'}}},'https://giscus.app');},[isDark]);
 useEffect(()=>{
  const url=new URL(window.location.href),token=url.searchParams.get('giscus');
  try{if(token){localStorage.setItem('giscus-session',JSON.stringify(token));url.searchParams.delete('giscus');history.replaceState(history.state,'',url);}setSession(token||JSON.parse(localStorage.getItem('giscus-session')||'""'));}catch{setSession('');}
  setOrigin(url.origin+url.pathname);
 },[pathname]);
 useEffect(()=>{
  function receive(event:MessageEvent){
   if(event.origin!=='https://giscus.app'||event.source!==frame.current?.contentWindow)return;
   const message=event.data?.giscus;if(!message||typeof message!=='object')return;
   if(typeof message.resizeHeight==='number'&&Number.isFinite(message.resizeHeight))setHeight(Math.max(200,Math.min(20000,message.resizeHeight)));
   if(message.signOut||(/Bad credentials|Invalid state|State has expired/.test(String(message.error||'')))){try{localStorage.removeItem('giscus-session');}catch{/* Storage may be disabled by the browser. */}setSession('');}
   else if(message.error&&!String(message.error).includes('Discussion not found'))setError('评论服务暂时无法连接，请稍后重试。');
  }
  window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);
 },[]);
 if(!commentsAllowed(pathname,config,commentPages,commentsEnabled))return null;
 if(!config.repoId||!config.categoryId)return <p className="mt-8 text-sm text-slate-500">评论配置待完善。</p>;
 const query=new URLSearchParams({repo:config.repo,repoId:config.repoId,category:config.category,categoryId:config.categoryId,term:thread||pathname,strict:'1',reactionsEnabled:'1',emitMetadata:'0',inputPosition:'top',theme:initialTheme.current,origin,session,description:'交流与留言',backLink:origin});
 return <section aria-label="评论区" className="mt-8 rounded-3xl bg-white/45 dark:bg-slate-900/35 backdrop-blur-xl border border-white/60 dark:border-white/10 p-4 md:p-6 shadow-lg shadow-indigo-500/5"><div className="flex items-center gap-3 mb-5"><span className="h-8 w-1 rounded-full bg-indigo-500/80" aria-hidden="true"/><div><h3 className="font-bold text-slate-800 dark:text-slate-100">交流与留言</h3><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">留下你的想法，和大家聊聊。</p></div></div>{error&&<p role="status" className="text-sm mb-3">{error}</p>}{origin&&<iframe ref={frame} title={`评论 ${thread||pathname}`} src={`https://giscus.app/zh-CN/widget?${query}`} onLoad={updateTheme} loading="lazy" allow="clipboard-write" scrolling="no" className="w-full border-0 rounded-2xl" style={{height}}/>}</section>;
}
