'use client';
import {usePathname} from 'next/navigation';
import {commentsAllowed} from '@/lib/comment-policy';
import {useSiteConfig} from './SiteConfigProvider';
import Comments from './Comments';
const paths=new Set(['/','/posts','/moments','/projects','/photowall','/timeline','/archives']);
export default function PageComments(){
 const pathname=usePathname(),config=useSiteConfig();
 // Music, friends, about, articles and individual moments already own their comment location.
 if((!paths.has(pathname)&&!/^\/series(?:\/[^/]+)?\/?$/.test(pathname))||!commentsAllowed(pathname,config.giscusConfig,config.commentPages))return null;
 return <div className="w-[94%] max-w-4xl mx-auto pb-20"><Comments/></div>;
}
