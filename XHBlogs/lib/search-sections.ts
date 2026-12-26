import type {Root,Element,Text} from 'hast';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import mathReferences from './math-references';

// Stop at the same heading IDs as the article renderer. Search does not need
// to highlight code or generate the much larger KaTeX DOM.
const parser=unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(mathReferences)
 .use(remarkRehype,{allowDangerousHtml:true}).use(rehypeRaw).use(rehypeSanitize).use(rehypeSlug).freeze();

export type SearchSection={id:string;title:string;text:string;terms:string};
function plain(node:Root|Element|Text):string{
 if(node.type==='text')return node.value;
 if(node.type==='element'&&node.tagName==='img')return String(node.properties.alt||'');
 return node.children.map(child=>child.type==='text'||child.type==='element'?plain(child):'').join('');
}
export function buildSearchSections(content:string):SearchSection[]{
 const tree=parser.runSync(parser.parse(content));
 let section:SearchSection={id:'',title:'',text:'',terms:''};
 const sections=[section];
 function visit(node:Root|Element|Text){
  if(node.type==='text'){section.text+=node.value;return;}
  if(node.type==='element'){
   const tag=node.tagName;
   if(/^h[1-6]$/.test(tag)){
    section={id:String(node.properties.id||''),title:plain(node).trim(),text:'',terms:''};
    sections.push(section);
    return;
   }
   if(tag==='pre'||tag==='code'&&Array.isArray(node.properties.className)&&node.properties.className.includes('language-math')){
    section.terms+=' '+plain(node);
    section.text+=' ';
    return;
   }
   if(tag==='img'){section.text+=' '+plain(node)+' ';return;}
   if(tag==='br'||tag==='hr')section.text+='\n';
  }
  for(const child of node.children)if(child.type==='element'||child.type==='text')visit(child);
  if(node.type==='element'&&/^(p|li|tr|td|th|blockquote|div)$/.test(node.tagName))section.text+='\n';
 }
 visit(tree);
 for(const item of sections){
  item.text=item.text.replace(/[ \t]+/g,' ').replace(/ *\n[\s\n]*/g,'\n').trim();
  item.terms=item.terms.replace(/\s+/g,' ').trim();
 }
 return sections;
}

export function searchExcerpt(text:string,q:string):string{
 const lines=text.split('\n').map(s=>s.trim()).filter(Boolean);
 const matches=lines.filter(s=>s.toLowerCase().includes(q));
 // Prefer a full sentence to a fragment such as “定义” or “若”.
 const line=matches.find(s=>s.length>=16)||matches[0]||lines.find(s=>s.length>=16)||lines[0]||'';
 const start=Math.max(0,line.toLowerCase().indexOf(q)-32);
 const length=Math.max(110,q.length+40);
 return (start?'…':'')+line.slice(start,start+length)+(line.length>start+length?'…':'');
}
