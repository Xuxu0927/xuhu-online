'use client';

import {useEffect,useSyncExternalStore,type ReactNode} from 'react';
import {Type} from 'lucide-react';
import {useSiteConfig} from './SiteConfigProvider';
import {fontOptions,isSiteFont,resolveSiteFont} from '../lib/font-preferences';

const storageKey='blog-font';
const changeEvent='blog-font-change';
let temporaryFont:string|undefined;

function getFont(){
 if(temporaryFont)return temporaryFont;
 try{const value=localStorage.getItem(storageKey);return isSiteFont(value)?value:'default';}
 catch{return 'default';}
}
function subscribe(listener:()=>void){
 window.addEventListener('storage',listener);
 window.addEventListener(changeEvent,listener);
 return ()=>{window.removeEventListener('storage',listener);window.removeEventListener(changeEvent,listener);};
}
const serverFont=()=>'default';
function useFont(){return useSyncExternalStore(subscribe,getFont,serverFont);}

export function FontPreference({children}:{children:ReactNode}){
 const preference=useFont(),config=useSiteConfig();
 const font=resolveSiteFont(preference,config.defaultFont);
 useEffect(()=>{document.documentElement.dataset.siteFont=font;},[font]);
 return children;
}

export function FontSelector({className='site-font-button'}:{className?:string}){
 const font=useFont(),config=useSiteConfig();
 const choices=['default',...fontOptions.map(option=>option.value)];
 const label=font==='default'?'默认字体':fontOptions.find(option=>option.value===font)?.label.split(' · ')[0]||'默认字体';
 return <button type="button" className={className} aria-label={`切换网站字体，当前${label}`} title={`当前：${label}；点击切换字体`} onClick={()=>{
   const value=choices[(choices.indexOf(font)+1)%choices.length];
   document.documentElement.dataset.siteFont=resolveSiteFont(value,config.defaultFont);
   try{if(value==='default')localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,value);temporaryFont=undefined;}catch{temporaryFont=value;}
   window.dispatchEvent(new Event(changeEvent));
  }}><Type size={14} aria-hidden="true"/><span aria-live="polite">{label}</span></button>;
}
