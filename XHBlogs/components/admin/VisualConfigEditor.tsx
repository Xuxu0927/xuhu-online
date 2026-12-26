'use client';
import AdminActions from './AdminActions';
import {useEffect,useRef,useState} from 'react';
import {Plus,ChevronUp,ChevronDown,Trash2,Upload} from 'lucide-react';
import SiteImage from '@/components/SiteImage';
import ImageField from './ImageField';
import RandomImageButton from './RandomImageButton';
import {defaultCommentPages,commentPageLabels} from '@/lib/comment-policy';
import {fontOptions,isSiteFont} from '@/lib/font-preferences';
import {isReadingSize,readingSizeKeys} from '@/lib/reading-sizes';
import ReadingSizeSettings from './ReadingSizeSettings';

type ObjectValue=Record<string,unknown>;
type Kind='settings'|'albums'|'friends'|'projects';
type Field={key:string;label:string;type?:'text'|'textarea'|'list'|'number'|'checkbox'|'image'|'font'|'project-category';hint?:string};
const isObject=(value:unknown):value is ObjectValue=>!!value&&typeof value==='object'&&!Array.isArray(value);
const fields:Record<Exclude<Kind,'settings'>,Field[]>={
 albums:[{key:'title',label:'相册名称'},{key:'description',label:'相册介绍',type:'textarea'},{key:'date',label:'日期'},{key:'cover',label:'封面',type:'image'}],
 friends:[{key:'name',label:'友链名称'},{key:'url',label:'网站链接'},{key:'description',label:'友链介绍',type:'textarea'},{key:'avatar',label:'头像',type:'image'},{key:'themeColor',label:'主题颜色'}],
 projects:[{key:'category',label:'项目分类',type:'project-category'},{key:'name',label:'项目名称'},{key:'description',label:'项目介绍',type:'textarea'},{key:'icon',label:'图标（文字或 Emoji）'},{key:'githubUrl',label:'项目链接'},{key:'tags',label:'标签（每行一个）',type:'list'}],
};
const settingGroups:{title:string;fields:Field[]}[]=[
 {title:'基本信息',fields:[{key:'title',label:'网站标题'},{key:'authorName',label:'作者名称'},{key:'bio',label:'个人简介',type:'textarea'},{key:'siteUrl',label:'网站地址'},{key:'buildDate',label:'建站时间',hint:'使用 ISO 日期，例如 2026-10-12T14:00:00+08:00'},{key:'navTitle',label:'导航名称'},{key:'navSuffix',label:'导航分隔符'},{key:'navAfter',label:'导航后缀'}]},
 {title:'图片与外观',fields:[{key:'defaultFont',label:'默认网站字体',type:'font'},{key:'avatarUrl',label:'头像',type:'image'},{key:'faviconUrl',label:'网站图标',type:'image'},{key:'defaultPostCover',label:'默认文章封面',type:'image'},{key:'photoWallImage',label:'照片墙默认图片',type:'image'},{key:'bgImages',label:'背景图片（每行一个地址）',type:'list',hint:'每 30 分钟切换一次。'},{key:'useGradient',label:'使用渐变背景',type:'checkbox'},{key:'themeColors',label:'渐变颜色（每行一个）',type:'list'},{key:'enableEffects',label:'背景粒子与点击特效',type:'checkbox'}]},
 {title:'阅读字号',fields:[]},
 {title:'社交链接',fields:[{key:'social.github',label:'GitHub'},{key:'social.gitee',label:'Gitee'},{key:'social.google',label:'Google 链接'},{key:'social.email',label:'邮箱'},{key:'social.qq',label:'QQ'},{key:'social.wechat',label:'微信'}]},
 {title:'页面标题',fields:[{key:'postsTitle',label:'文章页面标题'},{key:'seriesTitle',label:'专栏页面标题'},{key:'momentsTitle',label:'说说页面标题'},{key:'projectsTitle',label:'项目页面标题'},{key:'musicTitle',label:'音乐页面标题'},{key:'galleryTitle',label:'照片墙页面标题'},{key:'friendsTitle',label:'友链页面标题'},{key:'aboutTitle',label:'关于我页面标题'},{key:'archivesTitle',label:'归档页面标题'}]},
 {title:'页面文案',fields:[{key:'aboutIntroLabel',label:'关于我：介绍标签'},{key:'aboutActivityLabel',label:'关于我：动态标签'},{key:'friendApplyTitle',label:'友链申请标题'},{key:'friendApplyDescription',label:'友链申请说明',type:'textarea'}]},
 {title:'备案信息',fields:[{key:'icpConfig.name',label:'备案名称'},{key:'icpConfig.link',label:'备案链接'}]},
 {title:'评论',fields:[{key:'giscusConfig.enabled',label:'启用评论',type:'checkbox'},{key:'giscusConfig.repo',label:'评论仓库'},{key:'giscusConfig.repoId',label:'仓库 ID'},{key:'giscusConfig.category',label:'讨论分类'},{key:'giscusConfig.categoryId',label:'分类 ID'}]},
];
function readField(value:ObjectValue,key:string):unknown{
 return key.split('.').reduce<unknown>((current,part)=>isObject(current)?current[part]:undefined,value);
}
function writeField(value:ObjectValue,key:string,next:unknown):ObjectValue{
 const [head,...tail]=key.split('.');
 return {...value,[head]:tail.length?writeField(isObject(value[head])?value[head]:{},tail.join('.'),next):next};
}
export function parseConfig(value:string,kind:Kind):{data:unknown;error:string}{
 try{
  const data:unknown=JSON.parse(value);
  if(kind==='settings'){
   if(!isObject(data))throw new Error('网站配置必须是 JSON 对象。');
   for(const key of readingSizeKeys){
    if(data[key]!==undefined&&!isReadingSize(data[key]))throw new Error(`${key} 必须是 16–30 之间的整数，单位为 px。`);
   }
   for(const group of settingGroups)for(const field of group.fields){
    const current=readField(data,field.key);if(current===undefined)continue;
    if(field.type==='list'&&(!Array.isArray(current)||!current.every(item=>typeof item==='string')))throw new Error(`${field.label}必须是字符串数组。`);
    if(field.type==='checkbox'&&typeof current!=='boolean')throw new Error(`${field.label}必须是布尔值。`);
    if(field.type==='number'&&typeof current!=='number')throw new Error(`${field.label}必须是数字。`);
    if(field.type==='font'&&!isSiteFont(current))throw new Error('默认网站字体必须从候选字体中选择。');
    if(!['list','checkbox','number'].includes(field.type||'text')&&typeof current!=='string')throw new Error(`${field.label}必须是文字。`);
   }
  }else{
   if(!Array.isArray(data)||!data.every(isObject))throw new Error('集合必须是由对象组成的 JSON 数组。');
   for(const item of data){
    for(const field of fields[kind]){const current=item[field.key];if(current===undefined)continue;if(field.type==='project-category'&&current!=='mine'&&current!=='other')throw new Error('项目分类必须为我的项目或其他项目。');if(field.type==='list'?(!Array.isArray(current)||!current.every(part=>typeof part==='string')):typeof current!=='string')throw new Error(`${field.label}格式不正确。`);}
    if(kind==='albums'&&item.photos!==undefined&&(!Array.isArray(item.photos)||!item.photos.every(photo=>isObject(photo)&&typeof photo.url==='string'&&(photo.caption===undefined||typeof photo.caption==='string'))))throw new Error('相册照片必须包含图片地址和文字说明。');
   }
  }
  return {data,error:''};
 }catch(error){return {data:null,error:error instanceof SyntaxError?'JSON 格式有误，请修正后切换或保存。':(error as Error).message};}
}
function newItem(kind:Exclude<Kind,'settings'>):ObjectValue{
 const id=crypto.randomUUID();
 if(kind==='albums')return {id,title:'新相册',description:'',cover:'',date:new Date().toISOString().slice(0,10),photos:[]};
 if(kind==='friends')return {id,name:'新友链',url:'',description:'',avatar:'',themeColor:'rgba(99,102,241,0.5)'};
 return {id,category:'mine',name:'新项目',description:'',icon:'',githubUrl:'',tags:[]};
}
function FieldInput({field,value,onChange,upload,busy}:{field:Field;value:unknown;onChange:(value:unknown)=>void;upload:(file:File)=>Promise<string>;busy:boolean}){
 const [uploading,setUploading]=useState(false),[error,setError]=useState('');
 const callback=useRef(onChange),mounted=useRef(true);
 useEffect(()=>{callback.current=onChange;},[onChange]);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 const text=Array.isArray(value)?value.join('\n'):String(value??'');
 if(field.type==='image')return <ImageField label={field.label} value={text} onChange={onChange} upload={upload} disabled={busy}/>;
 if(field.type==='checkbox')return <label className="config-checkbox"><input type="checkbox" checked={value===true} onChange={event=>onChange(event.target.checked)}/>{field.label}</label>;
 if(field.type==='project-category')return <div className="config-field"><label>{field.label}<select className="admin-input" aria-label={field.label} value={value==='other'?'other':'mine'} onChange={event=>onChange(event.target.value)}><option value="mine">我的项目</option><option value="other">其他项目</option></select></label></div>;
 if(field.type==='font')return <div className="config-field"><label>{field.label}<select className="admin-input" aria-label={field.label} value={isSiteFont(value)?value:'source-han'} onChange={event=>onChange(event.target.value)}>{fontOptions.map(font=><option key={font.value} value={font.value} style={{fontFamily:font.preview}}>{font.label}</option>)}</select></label></div>;
 return <div className={`config-field ${field.type==='textarea'||field.type==='list'?'config-field-wide':''}`}><label>{field.label}
  {field.type==='textarea'||field.type==='list'?<textarea aria-label={field.label} className="admin-input" rows={field.type==='textarea'?3:4} value={text} onChange={event=>onChange(field.type==='list'?event.target.value.split('\n'):event.target.value)}/>:<input aria-label={field.label} className="admin-input" type={field.type==='number'?'number':'text'} step={field.type==='number'?'any':undefined} value={text} onChange={event=>onChange(field.type==='number'?Number(event.target.value):event.target.value)}/>}
 </label>{field.hint&&<p className="config-hint">{field.hint}</p>}{field.key==='bgImages'&&<RandomImageButton disabled={busy} onSelect={url=>onChange([...(Array.isArray(value)?value:[]),url])}/>}

 </div>;
}
export default function VisualConfigEditor({kind,json,onChange,onSave,busy,upload,initialItemId='' }:{kind:Kind;json:string;onChange:(json:string)=>void;onSave:(value:unknown)=>Promise<void>;busy:boolean;upload:(file:File)=>Promise<string>;initialItemId?:string}){
 const [mode,setMode]=useState<'visual'|'json'>('visual');
 const [expanded,setExpanded]=useState(initialItemId);
 const [pendingUploads,setPendingUploads]=useState(0);
 async function guardedUpload(file:File){setPendingUploads(count=>count+1);try{return await upload(file);}finally{setPendingUploads(count=>count-1);}}
 const {data,error}=parseConfig(json,kind);
 const update=(value:unknown)=>onChange(JSON.stringify(value,null,2));
 const label=kind==='settings'?'网站设置':kind==='albums'?'相册':kind==='friends'?'友链':'项目';
 const rows=Array.isArray(data)?data as ObjectValue[]:[];
 const patchRow=(index:number,value:ObjectValue)=>update(rows.map((row,i)=>i===index?value:row));
 function move(index:number,direction:number){const next=[...rows];[next[index],next[index+direction]]=[next[index+direction],next[index]];update(next);}
 return <section aria-label={`${label}配置`} className="config-editor"><fieldset disabled={busy||pendingUploads>0}><AdminActions>{kind!=='settings'&&<button type="button" className="admin-button" disabled={busy||pendingUploads>0||!!error} onClick={()=>{setMode('visual');const item=newItem(kind);setExpanded(String(item.id));update([...rows,item]);}}><Plus size={16}/>新建{label}</button>}<button type="button" className="admin-secondary" disabled={busy||pendingUploads>0||!!error} onClick={()=>void onSave(data)}>保存{label}</button></AdminActions><div className="config-modebar" role="group" aria-label="配置编辑方式"><button type="button" aria-pressed={mode==='visual'} disabled={!!error} onClick={()=>setMode('visual')}>可视化</button><button type="button" aria-pressed={mode==='json'} onClick={()=>setMode('json')}>JSON</button><span>{pendingUploads?'图片上传中，请稍候…':''}</span></div>
 {error&&<p role="alert" className="config-error">{error} 原有文件尚未修改。</p>}
 {mode==='json'?<label className="block">{label} JSON<textarea aria-label={`${label} JSON`} className="admin-input config-json" value={json} spellCheck={false} onChange={event=>onChange(event.target.value)}/></label>:!error&&kind==='settings'&&isObject(data)?<div className="space-y-5">{settingGroups.map(group=>
   group.title==='阅读字号'
    ? <ReadingSizeSettings key={group.title} data={data} onChange={(key,value)=>update({...data,[key]:value})}/>
    : <details key={group.title} className="config-group" name="site-setting-groups"><summary>{group.title}</summary><div className="config-fields">{group.fields.map(field=><FieldInput key={field.key} field={field} value={readField(data,field.key)} onChange={value=>update(writeField(data,field.key,value))} busy={busy} upload={guardedUpload}/>)}</div>{group.title==='评论'&&<div className="p-4 pt-0"><h4 className="font-semibold mb-3">各栏目评论开关</h4><div className="config-fields">{(Object.keys(defaultCommentPages) as (keyof typeof defaultCommentPages)[]).map(page=><FieldInput key={page} field={{key:`commentPages.${page}`,label:commentPageLabels[page],type:'checkbox'}} value={readField(data,`commentPages.${page}`)??defaultCommentPages[page]} onChange={value=>update(writeField(data,`commentPages.${page}`,value))} busy={busy} upload={guardedUpload}/>)}</div></div>}</details>)}</div>:!error&&kind!=='settings'&&<div className="space-y-5">{rows.map((row,index)=><details key={`${String(row.id)}-${index}`} name={`config-${kind}`} className="config-group admin-config-disclosure" open={expanded===String(row.id)} onToggle={event=>{if(event.currentTarget.open)setExpanded(String(row.id));else setExpanded(value=>value===String(row.id)?'':value);}}><summary><span className="admin-disclosure-title">{String(row.title||row.name||`${label} ${index+1}`)}</span><span className="admin-disclosure-meta">{kind==='albums'?`${Array.isArray(row.photos)?row.photos.length:0} 张照片`:kind==='projects'?(row.category==='other'?'其他项目':'我的项目'):''}</span><ChevronDown size={16}/></summary><div className="admin-disclosure-body"><div className="config-row-heading"><div><button type="button" aria-label={`上移${label} ${index+1}`} disabled={index===0} onClick={()=>move(index,-1)}><ChevronUp size={17}/></button><button type="button" aria-label={`下移${label} ${index+1}`} disabled={index===rows.length-1} onClick={()=>move(index,1)}><ChevronDown size={17}/></button><button type="button" aria-label={`删除${label} ${index+1}`} onClick={()=>{if(confirm(`从当前配置移除这个${label}？保存后生效。`))update(rows.filter((_,i)=>i!==index));}}><Trash2 size={17}/></button></div></div>
 <div className="config-fields">{fields[kind].map(field=><FieldInput key={field.key} field={field} value={row[field.key]} onChange={value=>patchRow(index,{...row,[field.key]:value})} busy={busy} upload={guardedUpload}/>)}</div>
 {kind==='albums'&&<div className="config-photos"><h4>照片</h4>{(Array.isArray(row.photos)?row.photos as ObjectValue[]:[]).map((photo,photoIndex)=><div key={photoIndex} className="config-photo"><FieldInput field={{key:'url',label:`照片 ${photoIndex+1}`,type:'image'}} value={photo.url} busy={busy} upload={guardedUpload} onChange={value=>patchRow(index,{...row,photos:(row.photos as ObjectValue[]).map((p,i)=>i===photoIndex?{...p,url:value}:p)})}/><label>说明<input className="admin-input" value={String(photo.caption||'')} onChange={event=>patchRow(index,{...row,photos:(row.photos as ObjectValue[]).map((p,i)=>i===photoIndex?{...p,caption:event.target.value}:p)})}/></label><button type="button" className="admin-delete" onClick={()=>patchRow(index,{...row,photos:(row.photos as ObjectValue[]).filter((_,i)=>i!==photoIndex)})}>移除照片</button></div>)}<button type="button" className="admin-secondary" onClick={()=>patchRow(index,{...row,photos:[...(Array.isArray(row.photos)?row.photos:[]),{url:'',caption:''}]})}><Plus size={15}/>添加照片</button></div>}
 </div></details>)}{!rows.length&&<p className="config-hint">暂时没有{label}</p>}</div>}
 
 </fieldset></section>;
}
