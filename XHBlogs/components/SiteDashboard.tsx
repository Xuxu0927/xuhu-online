'use client';
import {useSiteData} from './SiteConfigProvider';
import {useEffect,useState} from 'react';
import {Code2,Clock} from 'lucide-react';
export default function SiteDashboard(){
 const config=useSiteData().config,[uptime,setUptime]=useState('');
 const start=new Date(config.buildDate||'2026-10-12T14:00:00+08:00').getTime();
 useEffect(()=>{const update=()=>{const diff=Math.max(0,Date.now()-(Number.isFinite(start)?start:new Date('2026-10-12T14:00:00+08:00').getTime()));setUptime(`${Math.floor(diff/86400000)}天 ${Math.floor(diff/3600000)%24}小时`);};update();const timer=setInterval(update,60000);return ()=>clearInterval(timer);},[start]);
 const icp=config.icpConfig;
 return <footer className="site-footer md:col-span-12">
  <div className="site-footer-top"><p className="site-footer-name">{config.authorName}</p></div>
  <div className="site-footer-bottom"><span>© {new Date().getFullYear()} {config.authorName}</span><span className="site-footer-badge"><Clock size={13}/>已运行 {uptime||'…'}</span>
  {icp?.name?.trim()&&/^https?:\/\//.test(icp.link?.trim()||'')&&<a href={icp.link.trim()} target="_blank" rel="noopener noreferrer" className="hover:text-indigo-500">{icp.name.trim()}</a>}
  <a className="site-footer-badge hover:text-indigo-500" href="/feed.xml">RSS</a><span className="site-footer-badge"><Code2 size={13}/>Next.js 16 · React 19</span></div>
 </footer>;
}
