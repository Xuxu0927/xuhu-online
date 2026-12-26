import {readTextSnapshot} from '@/lib/file-snapshot';
import {readPosts} from '@/lib/posts';
import type {SeriesRecord} from '@/lib/series-view';
import MomentBackdrop from '@/components/MomentBackdrop';
import {formatArticleDate} from '@/lib/dates';
import SiteImage from '../components/SiteImage';
import {getContentRoot,contentPath} from "@/lib/content";
import fs from 'fs';
import path from 'path';
import matter from "@/lib/frontmatter";
import Link from 'next/link';

import Navbar from '../components/Navbar';
import PageTransition from '../components/PageTransition';
import SearchBar from '../components/SearchBar';
import {runtimeSiteConfig as siteConfig} from "@/lib/content";
import CloudPlayer from '../components/music/CloudPlayer';
import ThemeToggleBlock from '../components/ThemeToggleBlock';
import ProfileCard from '../components/ProfileCard';
import SiteDashboard from '../components/SiteDashboard';
import {readCollection} from "@/lib/content";
import type {Album} from "@/data/albums";
import LyricBar from '../components/music/LyricBar';
import { ToastProvider } from '../components/ToastProvider';

import LatestPostsCarousel from '../components/LatestPostsCarousel';

const formatUpdateTime = formatArticleDate;

export default function Home() {
 const albums=readCollection<Album>("albums");
  const allPosts=readPosts().sort((a,b)=>Number(b.pinned)-Number(a.pinned)).map(post=>({...post,formattedDate:formatUpdateTime(post.date)}));
  const top5Posts = allPosts.length > 0 ? allPosts.filter(post=>post.featured!==false).slice(0, 5) : [{ slug: 'none', title: '暂无文章', description: '快去写第一篇吧！', cover: siteConfig.defaultPostCover, date: '', formattedDate: '' }];

  const momentDirectory=contentPath('moments');
  const moments=fs.existsSync(momentDirectory)?fs.readdirSync(momentDirectory).filter(file=>file.endsWith('.md')).map(file=>{
    const {data,content}=matter(readTextSnapshot(path.join(momentDirectory,file)));
    return {date:String(data.date||''),content:content.trim(),images:Array.isArray(data.images)?data.images:[]};
  }).sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()):[];
  const realPhotoCount = albums.reduce((total, album) => total + album.photos.length, 0);
  const latestAlbum = albums.length > 0 ? albums[0] : { id: '', title: '照片墙', description: '查看摄影', cover: siteConfig.photoWallImage, date: '' };

  return (
    <ToastProvider>
      <div className="min-h-screen relative pb-10">
        <Navbar />
        <PageTransition>
          {/* 🌟 调整整体容器的内边距，适应手机端更小的屏幕 */}
          <div className="w-full max-w-6xl mx-auto mt-24 sm:mt-28 px-4 sm:px-6 lg:px-10 relative z-10">
            <SearchBar />

            <main className="flex flex-col gap-6 w-full mt-6">

              {/* 第一行：个人信息 + 播放器 */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
                {/* 手机上占满1列，电脑上占7列 */}
                <div className="col-span-1 lg:col-span-7 flex flex-col">
                    <ProfileCard seriesCount={readCollection<SeriesRecord>('series').length} postCount={allPosts.length} momentCount={moments.length} photoCount={realPhotoCount}/>
                </div>
                {/* 手机上占满1列，电脑上占5列 */}
                <div className="col-span-1 lg:col-span-5 flex flex-col">
                    <CloudPlayer/>
                </div>
              </div>

              {/* 歌词栏 */}
              <div className="w-full mt-[-10px]"><LyricBar/></div>

              {/* 第二行：文章轮播 + 照片墙 + 说说 + 主题切换 */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">

                {/* 左侧：文章轮播 (电脑端占4列，手机端排最上面) */}
                <div className="col-span-1 lg:col-span-4 flex flex-col min-h-[300px]">
                  <LatestPostsCarousel posts={top5Posts} />
                </div>

                {/* 右侧：组合面板 (电脑端占8列) */}
                <div className="col-span-1 lg:col-span-8 flex flex-col gap-6">

                  {/* 照片墙大海报 */}
                  <Link href="/photowall" className="w-full rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 shadow-xl overflow-hidden transition-all duration-700 hover:scale-[1.02] relative group min-h-[200px] sm:min-h-[220px] flex-shrink-0">
                    <SiteImage src={latestAlbum.cover} className="w-full h-full absolute inset-0 object-cover transition-transform duration-700 group-hover:scale-105 opacity-90"/>
                    <div className="absolute inset-0 bg-black/30 dark:bg-black/50 group-hover:bg-black/10 transition-colors duration-500"></div>
                    <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 right-6">
                      <h3 className="text-2xl sm:text-3xl font-bold text-white mb-1 sm:mb-2 underline decoration-pink-400">{latestAlbum.title}</h3>
                      <p className="text-white/90 text-sm sm:text-lg line-clamp-1">{latestAlbum.description}</p>
                    </div>
                  </Link>

                  {/* 底层网格：说说轮播 + 主题切换器 */}
                  {/* 手机上单列，平板上分3列比例分布 */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full flex-1">
                    <div className="sm:col-span-2 flex flex-col min-h-[200px]">
                      <Link href="/moments" className={`moment-surface ${moments[0]?.images.length?'has-background':''} flex-1 rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 shadow-xl p-6 relative overflow-hidden`}>
                        <MomentBackdrop images={moments[0]?.images}/>
                        <h3 className="text-lg font-bold mb-3">说说</h3>
                        <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap line-clamp-3">{moments[0]?.content||'暂无说说'}</p>
                        <p className="date-time text-sm text-slate-500 dark:text-slate-400 mt-4">{moments[0]?.date?formatUpdateTime(moments[0].date):'查看全部说说'} →</p>
                      </Link>
                    </div>
                    <div className="sm:col-span-1 flex flex-col min-h-[120px]">
                      <ThemeToggleBlock />
                    </div>
                  </div>

                </div>
              </div>

              {/* 底部数据面板 */}
              <div className="w-full mt-4"><SiteDashboard/></div>
            </main>
          </div>
        </PageTransition>
      </div>
    </ToastProvider>
  );
}
export const revalidate=60;

