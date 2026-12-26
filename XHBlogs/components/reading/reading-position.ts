import {shelf,updateShelf,type ReadingEntry,type ReadingSpot} from '@/lib/reading';

const readingLine=110;
const heading=(el:Element)=>/^H[1-6]$/.test(el.tagName)&&!!el.id;

/** Block offsets survive changes to font size and line wrapping. */
export function readingSpot(blocks:Element[]):ReadingSpot{
 if(!blocks.length)return {};
 let low=0,high=blocks.length;
 while(low+1<high){
  const mid=(low+high)>>1;
  if(blocks[mid].getBoundingClientRect().top<=readingLine)low=mid;
  else high=mid;
 }
 const rect=blocks[low].getBoundingClientRect();
 let start=low;
 while(start>0&&!heading(blocks[start]))start--;
 const section=heading(blocks[start])?blocks[start]:null;
 return {
  sectionId:section?.id||'',
  sectionTitle:section?.textContent?.trim().slice(0,90)||'',
  paragraph:low-start,
  fraction:Math.max(0,Math.min(1,(readingLine-rect.top)/Math.max(1,rect.height))),
 };
}

function scrollToSpot(content:HTMLElement,blocks:Element[],entry:ReadingEntry){
 const start=entry.sectionId?blocks.findIndex(b=>b.id===entry.sectionId):0;
 if(start>=0&&blocks[start]&&Number.isInteger(entry.paragraph)){
  let index=start;
  const desired=Math.min(blocks.length-1,start+Math.max(0,entry.paragraph!));
  while(index<desired&&!heading(blocks[index+1]))index++;
  const rect=blocks[index].getBoundingClientRect();
  const fraction=Number.isFinite(entry.fraction)?Math.min(1,Math.max(0,entry.fraction!)):0;
  window.scrollTo({top:scrollY+rect.top+rect.height*fraction-readingLine,behavior:'instant'});
 }else{
  // Older shelves lack anchors. Avoid restoring an absolute pixel value after reflow.
  const rect=content.getBoundingClientRect();
  window.scrollTo({top:scrollY+rect.top+rect.height*entry.progress-innerHeight,behavior:'instant'});
 }
}

export function trackReading(content:HTMLElement,path:string,title:string){
 let timer=0,frame=0,alive=true,scrolled=false,width=window.innerWidth;
 let entry=shelf()[path];
 // Query on demand; the code-block enhancer wraps pre elements after hydration.
 const blocks=()=>Array.from(content.children).filter(node=>!node.matches('br,span:empty'));
 function save(){
  if(!scrolled||!content.isConnected)return;
  scrolled=false;
  const rect=content.getBoundingClientRect();
  const progress=Math.max(0,Math.min(1,(innerHeight-rect.top)/Math.max(1,rect.height)));
  const patch={...readingSpot(blocks()),position:Math.max(0,scrollY),progress,done:progress>=.97||!!shelf()[path]?.done};
  updateShelf(path,title,patch);
  entry=shelf()[path];
 }
 const scroll=()=>{scrolled=true;clearTimeout(timer);timer=window.setTimeout(save,220);};
 function restore(){
  if(!alive||!content.isConnected)return;
  if(location.hash){
   let id:string;
   try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
   const anchor=document.getElementById(id);
   if(anchor&&content.contains(anchor))anchor.scrollIntoView({block:'start',behavior:'instant'});
   return;
  }
  if(scrolled||!entry?.position||scrollY>50||entry.progress>=.97)return;
  scrollToSpot(content,blocks(),entry);
 }
 document.fonts.ready.then(()=>{if(alive)frame=requestAnimationFrame(restore);});
 function resize(){
  if(width===innerWidth)return;
  width=innerWidth;
  if(!entry?.position||!content.isConnected||entry.progress>=.97||scrollY<=50)return;
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{if(alive)scrollToSpot(content,blocks(),entry);});
 }
 document.addEventListener('click',save,true);
 window.addEventListener('scroll',scroll,{passive:true});
 window.addEventListener('resize',resize);
 window.addEventListener('pagehide',save);
 return ()=>{
  alive=false;clearTimeout(timer);cancelAnimationFrame(frame);save();
  document.removeEventListener('click',save,true);
  window.removeEventListener('scroll',scroll);
  window.removeEventListener('resize',resize);
  window.removeEventListener('pagehide',save);
 };
}
