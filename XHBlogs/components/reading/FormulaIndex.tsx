'use client';
import {ArrowUpRight} from 'lucide-react';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';

type Formula={id:string;section:string;context:string;block:HTMLElement};

function visibleText(node:Element|null){
 if(!node)return '';
 // Do not copy inline formulas and their MathML just to read a caption.
 const walker=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
  acceptNode(child){
   if(child instanceof Element)return child.matches('.katex-mathml,button')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
   return NodeFilter.FILTER_ACCEPT;
  },
 });
 let text='';
 while(walker.nextNode())text+=walker.currentNode.nodeValue;
 return text.trim().replace(/\s+/g,' ');
}

function collect(content:HTMLElement){
 const entries:Formula[]=[];
 let section='',first=true,number=0;
 for(const node of content.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6,.katex-display')){
  if(!node.classList.contains('katex-display')){
   section=visibleText(node);first=true;continue;
  }
  number++;
  const previous=node.previousElementSibling;
  const anchor=previous?.id.startsWith('user-content-equation-')?previous:null;
  // Include the first display of each section and all explicitly numbered ones.
  if(!first&&!anchor&&!node.querySelector('.tag'))continue;
  first=false;
  if(!anchor&&!node.id){
   let id='reading-formula-'+number;
   while(document.getElementById(id))id+='-1';
   node.id=id;
  }
  const before=anchor?anchor.previousElementSibling:previous;
  const context=before?.matches('p,ol,ul')?visibleText(before):'';
  entries.push({id:anchor?.id||node.id,section:section||'公式 '+number,context:context.length>=4&&context.length<=100?context:'',block:node});
 }
 return entries;
}

function preview(host:Element,block:HTMLElement){
 if(host.firstElementChild)return;
 const copy=block.cloneNode(true) as HTMLElement;
 copy.removeAttribute('id');
 copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
 copy.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));
 copy.querySelector('.katex')?.removeAttribute('title');
 host.append(copy);
}

export default function FormulaIndex(){
 const [formulas,setFormulas]=useState<Formula[]>([]);
 const list=useRef<HTMLOListElement>(null);
 useEffect(()=>{
  const content=document.getElementById('article-content');
  if(content)setFormulas(collect(content));
 },[]);
 // Native <details> can show the links and first screen in its very first
 // frame. Keep visited previews between toggles, and build the rest just
 // ahead of the list's scroll position, not the article's scroll position.
 useLayoutEffect(()=>{
  const root=list.current;
  if(!root)return;
  const pending=new Map<Element,HTMLElement>();
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver((entries,self)=>{
   for(const entry of entries){
    const block=pending.get(entry.target);
    if(!entry.isIntersecting||!block)continue;
    preview(entry.target,block);
    self.unobserve(entry.target);
    pending.delete(entry.target);
   }
  },{root,rootMargin:'220px 0px'});
  root.querySelectorAll('.formula-sample').forEach((host,index)=>{
   const {block}=formulas[index];
   if(index<4||!observer)preview(host,block);
   else {pending.set(host,block);observer.observe(host);}
  });
  return ()=>{observer?.disconnect();pending.clear()};
 },[formulas]);
 if(!formulas.length)return null;
 return <details className="formula-index">
  <summary>本章公式 <span>{formulas.length}</span></summary>
  <ol ref={list} aria-label="本章公式">{formulas.map(formula=><li key={formula.id}>
   <a href={'#'+encodeURIComponent(formula.id)}><strong>{formula.section}</strong><span><span className="sr-only">回到原文</span><ArrowUpRight size={17} aria-hidden="true"/></span></a>
   {formula.context&&<p>{formula.context}</p>}
   <div className="formula-sample"/>
  </li>)}</ol>
 </details>;
}
