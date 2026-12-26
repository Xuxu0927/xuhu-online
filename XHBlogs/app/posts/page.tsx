import {readPosts} from '@/lib/posts';
import PostsClient from './PostsClient';
import {runtimeSiteConfig as config} from '@/lib/content';
import Navbar from '@/components/Navbar';
import PageTransition from '@/components/PageTransition';

export const revalidate=60;
export function generateMetadata(){return {title:`文章 | ${config.title}`};}
export default function PostsPage(){
 const posts=readPosts();
 return <div className="min-h-screen pb-20"><Navbar/><PageTransition><main className="page-shell">
  <PostsClient posts={posts} title={config.postsTitle}/>
 </main></PageTransition></div>;
}
