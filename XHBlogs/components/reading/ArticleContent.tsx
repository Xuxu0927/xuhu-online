'use client';
import {useEffect,useRef} from 'react';
import {useFeedback} from '../ToastProvider';
import 'katex/dist/katex.min.css';
import './article-content.css';

const languageLabels=new Map(Object.entries({
 py:'Python',python:'Python',python3:'Python',js:'JavaScript',javascript:'JavaScript',
 ts:'TypeScript',typescript:'TypeScript',jsx:'JSX',tsx:'TSX',html:'HTML',css:'CSS',
 cpp:'C++','c++':'C++',c:'C',cs:'C#',csharp:'C#',java:'Java',go:'Go',rust:'Rust',
 rb:'Ruby',ruby:'Ruby',php:'PHP',matlab:'MATLAB',r:'R',sql:'SQL',json:'JSON',
 md:'Markdown',markdown:'Markdown',yaml:'YAML',yml:'YAML',xml:'XML',tex:'TeX',latex:'LaTeX',
 sh:'Shell',shell:'Shell',bash:'Bash',zsh:'Zsh',ps1:'PowerShell',powershell:'PowerShell',
}));

function codeLanguage(code:HTMLElement){
 const name=Array.from(code.classList).find(value=>value.startsWith('language-'))?.slice(9);
 if(!name||/^(?:txt|text|plain|plaintext|no-?highlight)$/i.test(name))return '';
 return languageLabels.get(name.toLowerCase())??name;
}

function setCopyState(button:HTMLButtonElement,state:'idle'|'success'|'error'){
 const label=state==='success'?'已复制':state==='error'?'复制失败，请手动选择':'复制代码';
 button.dataset.state=state;button.setAttribute('aria-label',label);button.title=label;
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
 icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');
 icon.setAttribute('stroke-width','1.7');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');icon.setAttribute('aria-hidden','true');
 const path=document.createElementNS('http://www.w3.org/2000/svg','path');
 path.setAttribute('d',state==='success'?'m5 12 4 4L19 6':state==='error'?'m6 6 12 12M6 18 18 6':'M9 9h11v11H9zM5 15H4V4h11v1');icon.append(path);
 const status=document.createElement('span');status.className='article-code-status';status.textContent=label;
 button.replaceChildren(icon,status);
}

async function copyText(text:string):Promise<boolean>{
 if(window.isSecureContext&&navigator.clipboard){
  try{await navigator.clipboard.writeText(text);return true;}catch{/* Fall back for denied clipboard permissions. */}
 }
 const previous=document.activeElement as HTMLElement|null;
 const input=document.createElement('textarea');
 input.value=text;input.readOnly=true;
 input.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';
 document.body.append(input);input.focus();input.select();
 try{return document.execCommand('copy');}catch{return false;}
 finally{input.remove();previous?.focus({preventScroll:true});}
}

export default function ArticleContent({html}:{html:string}){
 const root=useRef<HTMLDivElement>(null);
 const feedback=useFeedback();
 useEffect(()=>{
  const cleanups:(()=>void)[]=[];
  for(const heading of root.current?.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')||[]){
   const button=document.createElement('button');
   button.type='button';button.className='copy-section';button.title='复制小节链接';
   button.setAttribute('aria-label','复制小节链接');
   const copyLink=async()=>{
    const url=new URL(location.href);
    url.hash=encodeURIComponent(heading.id);
    if(await copyText(url.href))feedback('小节链接已复制');
    else feedback('复制失败，请手动复制地址','error');
   };
   button.addEventListener('click',copyLink);
   heading.append(button);
   cleanups.push(()=>{button.removeEventListener('click',copyLink);button.remove();});
  }
  for(const pre of root.current?.querySelectorAll('pre')||[]){
   const code=pre.querySelector('code');if(!code)continue;
   let wrapper=pre.parentElement;
   if(!wrapper?.classList.contains('article-code-block')){
    wrapper=document.createElement('div');wrapper.className='article-code-block';pre.before(wrapper);wrapper.append(pre);
    const toolbar=document.createElement('div');toolbar.className='article-code-toolbar';
    const language=codeLanguage(code);
    if(language){
     const label=document.createElement('span');
     label.className='article-code-language';label.textContent=language;label.title=language;
     label.dataset.language=language.toLowerCase();
     toolbar.append(label);
    }
    const button=document.createElement('button');button.type='button';button.setAttribute('aria-live','polite');setCopyState(button,'idle');
    toolbar.append(button);wrapper.prepend(toolbar);
   }
   const button=wrapper.querySelector<HTMLButtonElement>('button[data-state]');if(!button)continue;
   let timer:ReturnType<typeof setTimeout>|undefined;
   const copy=async()=>{
    button.disabled=true;
    const success=await copyText(code.textContent||'');
    setCopyState(button,success?'success':'error');button.disabled=false;
    if(timer)clearTimeout(timer);
    timer=setTimeout(()=>{setCopyState(button,'idle');},2500);
   };
   button.addEventListener('click',copy);
   cleanups.push(()=>{button.removeEventListener('click',copy);if(timer)clearTimeout(timer);});
  }
  return ()=>cleanups.forEach(cleanup=>cleanup());
 },[html,feedback]);
 return <div id="article-content" ref={root} className="article-content prose prose-slate dark:prose-invert max-w-none" dangerouslySetInnerHTML={{__html:html}}/>;
}
