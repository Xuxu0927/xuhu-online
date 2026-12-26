import matter from './frontmatter';
export function parseMarkdownImport(source:string,filename:string){
 if(source.length>1_000_000)throw new Error('Markdown 正文过大，请控制在 100 万字符以内。');
 if(source.includes('\0')||source.includes('\uFFFD'))throw new Error('文件编码不正确，请使用 UTF-8 编码的 Markdown 文件。');
 const normalized=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 let parsed:ReturnType<typeof matter>;
 try{parsed=matter(normalized);}catch{throw new Error('文件头部的 YAML 格式有误，请检查标题、标签等信息。');}
 const {data,content}=parsed;
 const heading=content.match(/^#\s+(.+)$/m)?.[1]?.trim();
 const title=data.title.trim()||heading||filename.replace(/\.(md|markdown)$/i,'');
 if(title.length>300||data.description.length>2000||data.tags.length>50)throw new Error('标题、摘要或标签过长，请精简后再导入。');
 const hasRelativeImages=/!\[[^\]]*\]\(\s*(?!https?:|data:|\/|#)[^)]*\)/i.test(content);
 return {title,content,date:data.date,tags:data.tags,description:data.description,cover:data.cover,mood:data.mood,commentsEnabled:data.commentsEnabled,
  ...(data.featured!==undefined?{featured:data.featured}:{}),...(data.outline!==undefined?{outline:data.outline}:{}),hasRelativeImages};
}

type MarkdownNode={type:string;url?:string;identifier?:string;value?:string;children?:MarkdownNode[];position?:{start:{offset?:number;line:number};end:{offset?:number}}};
type Note=ReturnType<typeof parseMarkdownImport>;
type LocalImage={path:string;start:number;end:number};
export type DirectoryNote={path:string;note:Note;images:Map<string,File>;links:LocalImage[];missing:string[];warnings:string[];duplicate:boolean;coverPath?:string};

function localPath(source:string,raw:string){
 const link=raw.split(/[?#]/)[0];
 if(!link||/^(?:[a-z][a-z\d+.-]*:|\/)/i.test(link))return '';
 let decoded=link;
 try{decoded=decodeURIComponent(link)}catch{/* Retain literal percent signs in filenames. */}
 const parts=source.split('/').slice(0,-1);
 for(const piece of decoded.replace(/\\/g,'/').split('/')){
  if(!piece||piece==='.')continue;
  if(piece==='..'){if(parts.length<=1)return '!outside';parts.pop();}
  else parts.push(piece);
 }
 return parts.join('/').normalize('NFC');
}

export async function inspectDirectory(files:File[],existingTitles:string[]){
 const [{unified},{default:parse},{default:math},{default:gfm},{default:katex}]=await Promise.all([
  import('unified'),import('remark-parse'),import('remark-math'),import('remark-gfm'),import('katex')
 ]);
 const parser=unified().use(parse).use(math).use(gfm);
 const paths=new Map<string,File>();
 for(const file of files){
  const path=(file.webkitRelativePath||file.name).normalize('NFC');
  if(!path.split('/').some(part=>part.startsWith('.')))paths.set(path,file);
 }
 const notes:DirectoryNote[]=[];
 const key=(s:string)=>s.trim().normalize('NFKC').toLowerCase();
 const titles=new Set(existingTitles.map(key));
 const sources=[...paths.keys()].filter(p=>/\.(?:md|markdown)$/i.test(p)).sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}));
 if(!sources.length)throw Error('文件夹中没有 Markdown 文件。');
 for(const path of sources){
  const file=paths.get(path)!;
  if(file.size>2*1024*1024)throw Error(path+' 超过 2 MB。');
  let note:Note;
  try{note=parseMarkdownImport(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),file.name);}
  catch(error){throw Error(path+' · '+(error as Error).message)}
  const item:DirectoryNote={path,note,images:new Map(),links:[],missing:[],warnings:[],duplicate:titles.has(key(note.title))};
  titles.add(key(note.title));
  function register(url:string){
   const resolved=localPath(path,url);if(!resolved)return;
   const image=paths.get(resolved);
   if(!image||!/\.(png|jpe?g|webp|gif)$/i.test(image.name)){
    if(!item.missing.includes(url))item.missing.push(url);
    return;
   }
   item.images.set(resolved,image);
   return resolved;
  }
  if(note.cover)item.coverPath=register(note.cover);
  const tree:MarkdownNode=parser.parse(note.content);
  const nodes:MarkdownNode[]=[],refs=new Set<string>();
  function visit(node:MarkdownNode){
   if(node.type==='imageReference'&&node.identifier)refs.add(node.identifier);
   if(node.type==='image'||node.type==='definition')nodes.push(node);
   if((node.type==='math'||node.type==='inlineMath')&&node.value){
    const formula=node.value.replace(/\\label\{[^{}]+\}/g,'').replace(/\\(?:eqref|ref)\{[^{}]+\}/g,'1');
    try{katex.renderToString(formula,{displayMode:node.type==='math',strict:'ignore',throwOnError:true});}
    catch{item.warnings.push('正文第 '+node.position?.start.line+' 行公式请检查');}
   }
   node.children?.forEach(visit);
  }
  visit(tree);
  for(const node of nodes){
   if(node.type==='definition'&&!refs.has(node.identifier||''))continue;
   const start=node.position?.start.offset,end=node.position?.end.offset;
   if(start===undefined||end===undefined||!node.url)continue;
   const resolved=register(node.url);if(!resolved)continue;
   const raw=note.content.slice(start,end);
   const prefix=(node.type==='image'?/^!\[[\s\S]*?\]\(\s*/:/^\[[\s\S]*?\]:\s*/).exec(raw)?.[0];
   const dest=prefix&&/^(?:<(?:\\.|[^>])*>|(?:\\.|[^\s])+)/.exec(raw.slice(prefix.length))?.[0];
   if(!prefix||!dest){item.warnings.push('无法解析图片 '+node.url);continue;}
   const from=start+prefix.length;
   const length=node.type==='image'&&dest.endsWith(')')?dest.length-1:dest.length;
   item.links.push({path:resolved,start:from,end:from+length});
  }
  notes.push(item);
 }
 return notes;
}

export async function rewriteDirectoryImages(item:DirectoryNote,upload:(file:File)=>Promise<string>){
 const urls=new Map<string,string>();
 for(const [name,file] of item.images)urls.set(name,await upload(file));
 let content=item.note.content;
 for(const link of [...item.links].sort((a,b)=>b.start-a.start)){
  content=content.slice(0,link.start)+urls.get(link.path)!+content.slice(link.end);
 }
 const {hasRelativeImages,...parsed}=item.note;
 return {...parsed,content,cover:item.coverPath?urls.get(item.coverPath)!:parsed.cover};
}
