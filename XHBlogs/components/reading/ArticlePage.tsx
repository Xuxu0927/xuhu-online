import {readTextSnapshot} from '@/lib/file-snapshot';
import {readSeries} from '@/lib/series';
import ArticleSeriesNav from '@/components/reading/ArticleSeriesNav';
import SiteImage from '@/components/SiteImage';
import {notFound} from "next/navigation";
import {renderMarkdown} from "@/lib/markdown";
import {contentPath} from "@/lib/content";
import fs from 'fs';
import matter from "@/lib/frontmatter";
import {formatWritingDate} from '@/lib/dates';


// 引入高亮主题
import ArticleContent from '@/components/reading/ArticleContent';

import Navbar from '@/components/Navbar';
import PageTransition from '@/components/PageTransition';
import {runtimeSiteConfig as siteConfig} from "@/lib/content";
import ClientSocials from '@/components/ClientSocials';
import ReaderActions from './ReaderActions';
import ClientTOC from '@/components/reading/ClientTOC';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import ReadingControls from './ReadingControls';
import Comments from '@/components/Comments';
import SidebarLyric from '@/components/music/SidebarLyric';

async function getPostData(slug: string,seriesId?:string) {
  let fullPath:string;try{fullPath=contentPath(seriesId?'chapters':'posts',slug);}catch{notFound();}
  if(!fs.existsSync(fullPath))notFound();
  const fileContents = readTextSnapshot(fullPath);
  const {data,content:rawContent}=matter(fileContents);
  if(data.hidden===true)notFound();
  if(seriesId&&(data.seriesId!==seriesId||!readSeries().some(series=>series.id===seriesId&&series.articleIds.includes(slug))))notFound();
  const lines=rawContent.trimStart().split('\n');
  const first=lines[0].match(/^#\s+(.+?)\s*#*\s*$/);
  let content=first&&first[1].replace(/\s/g,'')===String(data.title).replace(/\s/g,'')?lines.slice(1).join('\n'):rawContent;

  // ==========================================
  // 🌟 前台渲染清洗区：终极防吞换行补丁！
  // ==========================================

  // 1. 强行修复数字列表缺少空格导致无法渲染为列表的 Bug (1.百度 -> 1. 百度)
  content = content.replace(/^(\s*\d+)\.([^ \n])/gm, '$1. $2');

  // 2. 🌟 拯救被 Markdown 引擎吞噬的“连续空行”！
  // 统一换行符，并清理纯空格的废弃空行
  content = content.replace(/\r\n/g, '\n').replace(/^[ \t]+$/gm, '');

  // 将代码块切开保护，只处理正文的连续空行！
  const blocks = content.split(/(```[\s\S]*?```)/g);
  content = blocks.map((block, index) => {
    // 奇数索引是代码块，原样返回，绝对不碰！
    if (index % 2 === 1) return block;

    // 偶数索引是正文。把 3 个以上的连续 \n 替换为真实的 <br/> 标签。
    // （3 个 \n 相当于中间空了 1 行真正的空白）
    return block.replace(/\n{3,}/g, (match) => {
      const brCount = match.length - 2;
      return '\n\n' + '<br/>'.repeat(brCount) + '\n\n';
    });
  }).join('');

  // ==========================================

  const processedContent = await renderMarkdown(content);

  return {
    minutes:Math.max(1,Math.ceil(content.replace(/\s/g,"").length/400)),
    slug,
    contentHtml: processedContent.toString(),
    title: data.title,
    commentsEnabled:data.commentsEnabled,
    date: data.date,
    tags: data.tags && Array.isArray(data.tags) ? data.tags : [],
    cover: data.cover || siteConfig.defaultPostCover
  };
}

export default async function ArticlePage({slug,seriesId}:{slug:string;seriesId?:string}){
  const postData=await getPostData(slug,seriesId);
  const collection=seriesId?readSeries().find(series=>series.id===seriesId):undefined;
  return (
    <div className="reading-page min-h-screen relative pb-20">
      <Navbar reading />
      <PageTransition>
        <main className="reading-layout w-[94%] max-w-[1200px] mx-auto mt-24 md:mt-28 flex flex-col lg:flex-row gap-6 md:gap-8 relative z-10">

          <article className="reading-paper flex-1 min-w-0 overflow-hidden">
            <div className="reading-cover relative">
              <SiteImage loading="eager" fetchPriority="high" src={postData.cover} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="reading-body">
              <div className="reading-bar">
                <Link className="reading-parent" prefetch={false} href={collection?`/series/${encodeURIComponent(collection.id)}`:'/posts'}>
                  <ArrowLeft size={16} aria-hidden="true"/>
                  <span>{collection?.title||'文章列表'}</span>
                </Link>
                <ReadingControls key={slug} hasEquations={postData.contentHtml.includes('class="katex-display')}/>
              </div>

              <header className="reading-intro">
                <h1>{postData.title}</h1>
                <div className="reading-meta">
                  <span className="date-time">{formatWritingDate(postData.date)}</span>
                  {postData.tags.map((tag:string)=><span className="reading-tag" key={tag}># {tag}</span>)}
                </div>
                <ReaderActions title={postData.title} minutes={postData.minutes}/>
              </header>

              {!seriesId&&<ArticleSeriesNav slug={slug} compact/>}
              <div className="reading-text-area"><ArticleContent html={postData.contentHtml}/></div>
              <ArticleSeriesNav slug={slug} preferred={seriesId} chapter={Boolean(seriesId)}/>

              <div className="mt-12 md:mt-16">
                <Comments thread={seriesId?`series/${seriesId}/${slug}`:`post/${slug}`} commentsEnabled={postData.commentsEnabled} />
              </div>

            </div>
          </article>

          <aside className="reader-sidebar w-full lg:w-[240px] flex flex-col gap-6 flex-shrink-0">
            <div className="bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl rounded-3xl p-6 border border-white/40 dark:border-white/10 shadow-xl text-center">
              <div className="w-20 h-20 mx-auto rounded-full p-1 bg-gradient-to-tr from-indigo-500 to-purple-500 shadow-md mb-4 transition-transform duration-500 hover:rotate-3">
                <SiteImage loading="eager" fetchPriority="high" src={siteConfig.avatarUrl} alt="avatar" className="w-full h-full rounded-full object-cover bg-white" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{siteConfig.authorName}</h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium mb-4">{siteConfig.bio}</p>
              <ClientSocials />
            </div>

            <SidebarLyric />

            <ClientTOC slug={slug} />
          </aside>
        </main>
      </PageTransition>
    </div>
  );
}

