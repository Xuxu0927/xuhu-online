'use client';
import {FileText,MessageSquare,FolderOpen,UserRound,Settings,Images,Handshake,Blocks,Music2,BookOpen,Cpu,History,Activity} from 'lucide-react';
export type AdminSection='articles'|'drafts'|'editor'|'moments'|'about'|'settings'|'albums'|'friends'|'projects'|'music'|'media'|'series'|'gpu'|'recovery'|'insights';
const groups=[
 {label:'内容管理',items:[{key:'articles',label:'文章',icon:FileText},{key:'series',label:'专栏',icon:BookOpen},{key:'moments',label:'说说',icon:MessageSquare},{key:'drafts',label:'草稿箱',icon:FolderOpen},{key:'recovery',label:'版本与回收站',icon:History},{key:'about',label:'关于',icon:UserRound}]},
 {label:'网站管理',items:[{key:'insights',label:'运行统计',icon:Activity},{key:'settings',label:'网站设置',icon:Settings},{key:'music',label:'音乐',icon:Music2},{key:'albums',label:'相册',icon:Images},{key:'media',label:'图库管理',icon:Images},{key:'friends',label:'友链',icon:Handshake},{key:'projects',label:'项目',icon:Blocks}]},
 {label:'研究工具',items:[{key:'gpu',label:'GPU实验台',icon:Cpu}]},
] as const;
export default function AdminNavigation({section,onSelect}:{section:AdminSection;onSelect:(section:AdminSection)=>void}){
 return <nav className="admin-navigation" aria-label="后台导航">{groups.map(group=><section key={group.label} aria-label={group.label}><h2>{group.label}</h2><div>{group.items.map(({key,label,icon:Icon})=><button key={key} type="button" aria-current={section===key?'page':undefined} onClick={()=>onSelect(key)}><Icon size={18}/><span>{label}</span></button>)}</div></section>)}</nav>;
}
