'use client';
import {useEffect,useState} from 'react';
import {cmsFetch} from './cms-client';
type Stats={created?:string;uptime?:number;daily?:number;weekly?:number;backup?:string;available?:number;total?:number;diskTotal:number;diskFree:number;views?:number;slow?:number;hit?:number|null;ttfb?:number|null;popular?:[string,number][]};
export default function InsightsPanel(){
 const [data,setData]=useState<Stats>(),[error,setError]=useState('');
 useEffect(()=>{let active=true;const load=()=>cmsFetch<{data:Stats}>('insights').then(r=>{if(active){setData(r.data);setError('')}}).catch(e=>{if(active)setError(e.message)});
  void load();const id=setInterval(load,60000);return()=>{active=false;clearInterval(id)}},[]);
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p>正在读取…</p>;
 const gb=(n:number)=>(n/1024**3).toFixed(1)+' GB';
 const cards=[
  ['磁盘可用',gb(data.diskFree)+' / '+gb(data.diskTotal)],['内存可用',data.total?gb(data.available||0)+' / '+gb(data.total):'—'],
  ['运行时间',data.uptime?Math.floor(data.uptime/86400)+' 天 '+Math.floor(data.uptime/3600)%24+' 小时':'—'],
  ['每日 / 每周备份',data.daily!=null?data.daily+' / '+data.weekly:'—'],
  ['页面访问',data.views??'—'],['慢请求 ≥ 500 ms',data.slow??'—'],
  ['缓存命中率',data.hit!=null?data.hit+'%':'—'],['上游响应头 P95',data.ttfb!=null?data.ttfb+' ms':'—']
 ];
 return <section><p className="mb-4 text-sm">近 24 小时 · {data.created?'更新于 '+new Date(data.created).toLocaleString('zh-CN'):'等待服务器采样'}</p>
 <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">{cards.map(([label,value])=><div key={label} className="rounded-2xl p-4 bg-slate-400/10"><small>{label}</small><p className="mt-2 font-bold text-lg">{value}</p></div>)}</div>
 {data.backup&&<p className="my-4 text-sm">最近每日备份　{new Date(data.backup).toLocaleString('zh-CN')}</p>}
 <h3 className="mt-7 mb-3">文章与专栏访问量</h3>{data.popular?.map(([title,count])=><div key={title} className="flex justify-between gap-3 py-3 border-b border-slate-400/20"><span className="break-all">{title}</span><strong>{count}</strong></div>)}
 <p className="text-sm opacity-75 mt-5">统计公开页面的成功访问，含站内跳转，不含自动预取。缓存命中率只计算带缓存标记的请求。</p></section>
}
