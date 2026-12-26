import imageDelivery from './image-delivery';
import {markdownRenderCache} from './render-cache';
import {unified} from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeRaw from 'rehype-raw';
import rehypeSlug from 'rehype-slug';
import rehypeSanitize from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import mathReferences from './math-references';
const markdownProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(mathReferences)
  .use(remarkRehype,{allowDangerousHtml:true}).use(rehypeRaw).use(rehypeSanitize)
  .use(imageDelivery).use(rehypeSlug).use(rehypeHighlight).use(rehypeKatex).use(rehypeStringify).freeze();

export async function renderUncached(markdown:string){
 return String(await markdownProcessor.process(markdown));
}
export function renderMarkdown(markdown:string):Promise<string>{
 return markdownRenderCache.get(markdown,()=>renderUncached(markdown));
}
