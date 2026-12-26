import {readPosts} from '@/lib/posts';
import {getContentRoot} from "@/lib/content";
import fs from 'fs';
import path from 'path';
import matter from "@/lib/frontmatter";
import Navbar from '../../components/Navbar';
import PageTransition from '../../components/PageTransition';
import {runtimeSiteConfig as siteConfig} from "@/lib/content";
import TimelineClient from '../../components/TimelineClient';
// 🌟 1. 引入 ToastProvider 喵！
import { ToastProvider } from '../../components/ToastProvider';

export function generateMetadata(){ return {
  title: "归档与探索 | " + siteConfig.title,
}; }

export default function Timeline() {
  const posts = readPosts();
  return (
    // 🌟 2. 在最外层用 ToastProvider 包裹整个页面
    <ToastProvider>
      <div className="min-h-screen relative pb-32">
        <Navbar />
        <PageTransition>
          <TimelineClient posts={posts} />
        </PageTransition>
      </div>
    </ToastProvider>
  );
}
export const revalidate=60;
