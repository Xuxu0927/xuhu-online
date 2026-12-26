'use client';
import {useState,useEffect,useRef,type ReactNode} from 'react';
import {EditorContent,useEditor,useEditorState} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {Markdown} from '@tiptap/markdown';
import {TableKit} from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Mathematics from '@tiptap/extension-mathematics';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import katex from 'katex';
import {Bold,Italic,Heading2,Quote,List,Code2,Table2,Undo2,Redo2,Link2,Sigma,Columns2,Eye,FileCode2,PenLine,Upload} from 'lucide-react';
import ArticleContent from '../reading/ArticleContent';
import RandomImageButton from './RandomImageButton';
import './editor.css';

type Props={title?:string;content:string;onChange:(value:string)=>void;upload?:(file:File)=>Promise<string>;onUploadState?:(busy:boolean)=>void};
type Formula={latex:string;block:boolean;pos?:number};
const SubscriptMarkdown=Subscript.extend({renderMarkdown:(node,helpers)=>`<sub>${helpers.renderChildren(node.content||[])}</sub>`});
const SuperscriptMarkdown=Superscript.extend({renderMarkdown:(node,helpers)=>`<sup>${helpers.renderChildren(node.content||[])}</sup>`});
function Tool({label,children,onClick,active=false}:{label:string;children:ReactNode;onClick:()=>void;active?:boolean}){
 return <button type="button" className="editor-tool" title={label} aria-label={label} aria-pressed={active} onClick={onClick}>{children}</button>;
}
function FormulaDialog({value,onClose,onApply}:{value:Formula;onClose:()=>void;onApply:(formula:Formula)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [latex,setLatex]=useState(value.latex),[block,setBlock]=useState(value.block);
 useEffect(()=>{dialog.current?.showModal();},[]);
 let html='',error='';
 try{html=katex.renderToString(latex,{displayMode:block,throwOnError:true,trust:false,maxExpand:1000});}catch{error='公式语法有误，请检查 LaTeX。';}
 return <dialog ref={dialog} className="formula-dialog" onCancel={onClose} aria-labelledby="formula-title"><form onSubmit={e=>{e.preventDefault();if(!error&&latex.trim())onApply({...value,latex,block});}}>
  <h3 id="formula-title">{value.pos===undefined?'插入公式':'编辑公式'}</h3><p className="editor-hint">输入 LaTeX 内容，无需添加 $ 符号。</p>
  <label htmlFor="formula-latex">LaTeX 公式</label><textarea autoFocus id="formula-latex" className="admin-input font-mono min-h-28" value={latex} onChange={e=>setLatex(e.target.value)}/>
  <label className="formula-layout"><input type="checkbox" checked={block} disabled={value.pos!==undefined} onChange={e=>setBlock(e.target.checked)}/> 独立成行的公式</label>
  <div className="formula-samples">{[['分数','\\frac{a}{b}'],['根号','\\sqrt{x^2+y^2}'],['向量','\\vec{F}=m\\vec{a}'],['矩阵','\\begin{pmatrix}a & b\\\\c & d\\end{pmatrix}']].map(([label,example])=><button key={label} type="button" onClick={()=>setLatex(example)}>{label}</button>)}</div>
  <div className="formula-preview article-content" aria-label="公式预览">{error?<p role="alert">{error}</p>:<div dangerouslySetInnerHTML={{__html:html}}/>}</div>
  <footer><button type="button" className="admin-secondary" onClick={onClose}>取消</button><button className="admin-button" disabled={!!error||!latex.trim()}>{value.pos===undefined?'插入公式':'更新公式'}</button></footer>
 </form></dialog>;
}
function RichEditor({content,onChange,upload,onUploadState,registerUpload}:Props&{registerUpload:(handler:((files:File[])=>Promise<void>)|null)=>void}){
 const [formula,setFormula]=useState<Formula|null>(null),[link,setLink]=useState<string|null>(null);
 const editor=useEditor({extensions:[StarterKit,Markdown,TableKit,Image,TaskList,TaskItem.configure({nested:true}),SubscriptMarkdown,SuperscriptMarkdown,Mathematics.configure({katexOptions:{throwOnError:false,trust:false},inlineOptions:{onClick:(node,pos)=>setFormula({latex:node.attrs.latex,block:false,pos})},blockOptions:{onClick:(node,pos)=>setFormula({latex:node.attrs.latex,block:true,pos})}})],content,contentType:'markdown',immediatelyRender:false,onUpdate:({editor})=>onChange(editor.getMarkdown()),editorProps:{handleDrop:(_view,event)=>{const files=Array.from(event.dataTransfer?.files||[]).filter(file=>file.type.startsWith('image/'));if(!upload||!files.length)return false;event.preventDefault();void addImages(files);return true;},handlePaste:(_view,event)=>{const files=Array.from(event.clipboardData?.files||[]).filter(file=>file.type.startsWith('image/'));if(!upload||!files.length)return false;event.preventDefault();void addImages(files);return true;},attributes:{class:'article-content rich-editor-body outline-none','aria-label':'富文本正文',role:'textbox','aria-multiline':'true'}}});
 async function addImages(files:File[]){if(!upload||!editor)return;onUploadState?.(true);try{for(const file of files){const src=await upload(file);if(!editor.isDestroyed)editor.chain().focus().setImage({src,alt:file.name.replace(/\.[^.]+$/,'')}).run();}}catch{}finally{onUploadState?.(false);}}
 useEffect(()=>{registerUpload(addImages);return()=>registerUpload(null);});
 const active=useEditorState({editor,selector:({editor})=>({bold:editor?.isActive('bold'),italic:editor?.isActive('italic'),heading:editor?.isActive('heading',{level:2}),quote:editor?.isActive('blockquote'),list:editor?.isActive('bulletList'),code:editor?.isActive('codeBlock')})});
 useEffect(()=>{if(editor&&editor.getMarkdown()!==content)editor.commands.setContent(content,{contentType:'markdown',emitUpdate:false});},[editor,content]);
 if(!editor)return <p className="p-5">正在载入编辑器…</p>;
 return <div><div className="editor-toolbar" role="toolbar" aria-label="富文本工具栏">
  <Tool label="粗体" active={active?.bold} onClick={()=>editor.chain().focus().toggleBold().run()}><Bold/></Tool><Tool label="斜体" active={active?.italic} onClick={()=>editor.chain().focus().toggleItalic().run()}><Italic/></Tool>
  <Tool label="二级标题" active={active?.heading} onClick={()=>editor.chain().focus().toggleHeading({level:2}).run()}><Heading2/></Tool><Tool label="引用" active={active?.quote} onClick={()=>editor.chain().focus().toggleBlockquote().run()}><Quote/></Tool>
  <Tool label="无序列表" active={active?.list} onClick={()=>editor.chain().focus().toggleBulletList().run()}><List/></Tool><Tool label="代码块" active={active?.code} onClick={()=>editor.chain().focus().toggleCodeBlock().run()}><Code2/></Tool>
  <Tool label="插入表格" onClick={()=>editor.chain().focus().insertTable({rows:3,cols:3,withHeaderRow:true}).run()}><Table2/></Tool><Tool label="插入链接" onClick={()=>setLink(editor.getAttributes('link').href||'')}><Link2/></Tool>
  <Tool label="上标" onClick={()=>editor.chain().focus().toggleSuperscript().run()}><span>x²</span></Tool><Tool label="下标" onClick={()=>editor.chain().focus().toggleSubscript().run()}><span>x₂</span></Tool>
  <Tool label="插入数学公式" onClick={()=>setFormula({latex:'x^2 + y^2 = z^2',block:false})}><Sigma/></Tool><span className="editor-tool-divider"/>
  <RandomImageButton onSelect={url=>editor.chain().focus().setImage({src:url,alt:"风景"}).run()}/>
  <Tool label="撤销" onClick={()=>editor.chain().focus().undo().run()}><Undo2/></Tool><Tool label="重做" onClick={()=>editor.chain().focus().redo().run()}><Redo2/></Tool>
 </div>
 {link!==null&&<form className="editor-link-form" onSubmit={e=>{e.preventDefault();if(!link||/^(https?:\/\/|mailto:|\/|#)/i.test(link)){editor.chain().focus().extendMarkRange('link').setLink({href:link}).run();setLink(null);}}}><label>链接地址<input autoFocus className="admin-input" value={link} onChange={e=>setLink(e.target.value)} placeholder="https://"/></label><button className="admin-button">应用链接</button><button type="button" className="admin-secondary" onClick={()=>setLink(null)}>取消</button></form>}
 <EditorContent editor={editor}/>
 {formula&&<FormulaDialog value={formula} onClose={()=>setFormula(null)} onApply={value=>{const chain=editor.chain().focus();if(value.pos!==undefined){if(value.block)chain.updateBlockMath({latex:value.latex,pos:value.pos}).run();else chain.updateInlineMath({latex:value.latex,pos:value.pos}).run();}else if(value.block)chain.insertBlockMath({latex:value.latex}).run();else chain.insertInlineMath({latex:value.latex}).run();setFormula(null);}}/>}
 </div>;
}
export default function MarkdownEditor({title='',content,onChange,upload,onUploadState}:Props){
 const [mode,setMode]=useState<'markdown'|'rich'|'preview'>('markdown'),[split,setSplit]=useState(true),[html,setHtml]=useState(''),[previewError,setPreviewError]=useState(''),[formula,setFormula]=useState<Formula|null>(null);
 const current=useRef(content),change=useRef(onChange);current.current=content;change.current=onChange;
 const richUpload=useRef<((files:File[])=>Promise<void>)|null>(null);
 const imageInput=useRef<HTMLInputElement>(null),[uploading,setUploading]=useState(false);
 async function addImages(files:File[]){if(!upload||uploading)return;const marker=`\n<!-- uploading-${crypto.randomUUID()} -->\n`;const position=input.current?.selectionStart??current.current.length;const next=current.current.slice(0,position)+marker+current.current.slice(position);current.current=next;change.current(next);setUploading(true);onUploadState?.(true);let markdown='';try{for(const file of files){const url=await upload(file);markdown+=`\n![图片](${url})\n`;}}catch{}finally{const updated=current.current.replace(marker,markdown);current.current=updated;change.current(updated);setUploading(false);onUploadState?.(false);}}
 const input=useRef<HTMLTextAreaElement>(null),selection=useRef({start:0,end:0});
 useEffect(()=>{
  let cancelled=false;
  const timer=setTimeout(()=>{Promise.all([import('@/lib/markdown'),import('@/lib/prepare-markdown')]).then(([renderer,source])=>renderer.renderMarkdown(source.prepareMarkdown(content,title))).then(value=>{if(!cancelled){setHtml(value);setPreviewError('');}}).catch(()=>{if(!cancelled)setPreviewError('预览生成失败，请稍后重试。');});},250);
  return ()=>{cancelled=true;clearTimeout(timer);};
 },[content,title]);
 function insert(before:string,after='',placeholder='',replaceSelection=false){
  const start=input.current?.selectionStart??selection.current.start,end=input.current?.selectionEnd??selection.current.end;
  const selected=replaceSelection?placeholder:content.slice(start,end)||placeholder;
  onChange(content.slice(0,start)+before+selected+after+content.slice(end));
  requestAnimationFrame(()=>{input.current?.focus();input.current?.setSelectionRange(start+before.length,start+before.length+selected.length);});
 }
 return <div className="markdown-editor">
  {upload&&<div className="editor-uploadbar"><button type="button" className="admin-secondary" disabled={uploading} onClick={()=>imageInput.current?.click()}><Upload size={15}/>{uploading?'正在上传…':'上传正文图片'}</button><span>拖入或粘贴本地图片，自动上传并插入正文</span><input ref={imageInput} aria-label="上传正文图片" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={event=>{const files=Array.from(event.target.files||[]);event.target.value='';if(mode==='rich'&&richUpload.current)void richUpload.current(files);else void addImages(files);}}/></div>}
  <header className="editor-modebar"><div role="group" aria-label="编辑模式">{([['markdown','Markdown',FileCode2],['rich','富文本',PenLine],['preview','预览',Eye]] as const).map(([key,label,Icon])=><button key={key} type="button" aria-pressed={mode===key} onClick={()=>setMode(key)}><Icon size={15}/>{label}</button>)}</div>{mode==='markdown'&&<Tool label="分栏预览" active={split} onClick={()=>setSplit(!split)}><Columns2/></Tool>}</header>
  {mode==='rich'?<RichEditor content={content} onChange={onChange} upload={upload} registerUpload={handler=>{richUpload.current=handler;}} onUploadState={value=>{setUploading(value);onUploadState?.(value);}}/>:<>
   {mode==='markdown'&&<div className="editor-toolbar" role="toolbar" aria-label="Markdown 工具栏"><RandomImageButton onSelect={url=>insert('![风景](',')',url,true)}/>
    <Tool label="粗体" onClick={()=>insert('**','**','粗体文字')}><Bold/></Tool><Tool label="斜体" onClick={()=>insert('*','*','斜体文字')}><Italic/></Tool><Tool label="二级标题" onClick={()=>insert('\n## ','\n','标题')}><Heading2/></Tool><Tool label="引用" onClick={()=>insert('\n> ','\n','引用内容')}><Quote/></Tool>
    <Tool label="无序列表" onClick={()=>insert('\n- ','\n','列表内容')}><List/></Tool><Tool label="代码块" onClick={()=>insert('\n```text\n','\n```\n','代码')}><Code2/></Tool><Tool label="插入链接" onClick={()=>insert('[','](https://)','链接文字')}><Link2/></Tool><Tool label="插入表格" onClick={()=>insert('\n| 标题 | 内容 |\n| --- | --- |\n| 示例 | 示例 |\n')}><Table2/></Tool>
    <Tool label="插入数学公式" onClick={()=>{selection.current={start:input.current?.selectionStart||0,end:input.current?.selectionEnd||0};setFormula({latex:'x^2 + y^2 = z^2',block:false});}}><Sigma/></Tool>
   </div>}
   <div className={`editor-panes ${mode==='markdown'&&split?'editor-panes-split':''}`}>
    {mode==='markdown'&&<section className="editor-source"><label htmlFor="markdown-body" className="editor-pane-title">Markdown 正文</label><textarea ref={input} id="markdown-body" spellCheck={false} onDragOver={event=>{if(upload&&event.dataTransfer.types.includes('Files'))event.preventDefault();}} onDrop={event=>{const files=Array.from(event.dataTransfer.files).filter(file=>file.type.startsWith('image/'));if(upload&&files.length){event.preventDefault();void addImages(files);}}} onPaste={event=>{const files=Array.from(event.clipboardData.files).filter(file=>file.type.startsWith('image/'));if(upload&&files.length){event.preventDefault();void addImages(files);}}} value={content} onChange={e=>onChange(e.target.value)} placeholder="从这里开始写作… 支持 Markdown 和 LaTeX 公式。"/></section>}
    {(mode==='preview'||split)&&<section className="editor-preview" aria-label="正文预览"><div className="editor-pane-title">实时预览</div>{previewError?<p role="alert" className="p-5">{previewError}</p>:content?<ArticleContent html={html}/>:<p className="editor-preview-empty">正文将在这里显示，公式与前台使用相同的渲染方式。</p>}</section>}
   </div>
  </>}
  <footer className="editor-footnote"><span>{content.length.toLocaleString()} 字符</span><span>行内公式 $…$ · 独立公式 $$…$$</span></footer>
  {formula&&<FormulaDialog value={formula} onClose={()=>setFormula(null)} onApply={value=>{const delimiter=value.block?'\n$$\n':'$';insert(delimiter,value.block?'\n$$\n':'$',value.latex,true);setFormula(null);}}/>}
 </div>;
}
