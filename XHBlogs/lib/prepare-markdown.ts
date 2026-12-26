import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';

const parser=unified().use(remarkParse).use(remarkGfm).use(remarkMath).freeze();

/** Preserve the original source inside every code, math and HTML node. */
export function prepareMarkdown(rawContent:string,title:string):string{
 const heading=rawContent.match(/^(?:[ \t]*\r?\n)* {0,3}#[ \t]+([^\r\n]+?)(?:[ \t]+#+)?[ \t]*(?:\r?\n|$)/);
 const source=heading&&heading[1].replace(/\s/g,'')===title.replace(/\s/g,'')
  ?rawContent.slice(heading[0].length):rawContent;
 if(!/(?:\r?\n[ \t]*){3}|^ {0,3}\d{1,9}\.\p{Script=Han}/mu.test(source))return source;
 const nodes=parser.parse(source).children;
 let cursor=0,output='';
 for(const node of nodes){
  const start=node.position!.start.offset!,end=node.position!.end.offset!;
  const gap=source.slice(cursor,start);
  // Retain additional blank lines only BETWEEN top-level blocks.
  output+=cursor?gap.replace(/\r?\n(?:[ \t]*\r?\n){2,}/g,space=>{
   const eol=space.startsWith('\r')?'\r\n':'\n';
   return eol.repeat(2)+'<br/>'.repeat(space.split('\n').length-3)+eol.repeat(2);
  }):gap;
  const block=source.slice(start,end);
  // Compatibility with previous Chinese lists, restricted to plain paragraph text.
  output+=node.type==='paragraph'&&node.children[0]?.type==='text'
   ?block.replace(/^(\d{1,9}\.)(?=\p{Script=Han})/u,'$1 '):block;
  cursor=end;
 }
 return output+source.slice(cursor);
}
