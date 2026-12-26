'use client';
import {useEffect,useRef,useState} from 'react';

type Formula={id:string;section:string;context:string;block:HTMLElement};

function visibleText(node:Element|null){
 if(!node)return '';
 const copy=node.cloneNode(true) as Element;
 copy.querySelectorAll('.katex-mathml,button').forEach(item=>item.remove());
 return (copy.textContent||'').trim().replace(/\s+/g,' ');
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

function Preview({block}:{block:HTMLElement}){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const copy=block.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  copy.querySelectorAll('[tabindex]').forEach(el=>el.removeAttribute('tabindex'));
  host.current?.replaceChildren(copy);
 },[block]);
 return <div ref={host} className="formula-sample"/>;
}

export default function FormulaIndex(){
 const [formulas,setFormulas]=useState<Formula[]>([]);
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  const content=document.getElementById('article-content');
  if(content)setFormulas(collect(content));
 },[]);
 if(!formulas.length)return null;
 return <details className="formula-index" onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>本章公式 <span>{formulas.length}</span></summary>
  {open&&<ol>{formulas.map(formula=><li key={formula.id}>
   <a href={'#'+encodeURIComponent(formula.id)}><strong>{formula.section}</strong><span>回到原文 ↗</span></a>
   {formula.context&&<p>{formula.context}</p>}
   <Preview block={formula.block}/>
  </li>)}</ol>}
 </details>;
}
