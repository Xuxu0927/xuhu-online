"use client";
import PageHeader from '@/components/PageHeader';

import {useSiteConfig} from '@/components/SiteConfigProvider';
import {formatArticleDate} from '@/lib/dates';
import { useState, useMemo, useRef, useEffect } from 'react';
import TimelineNode from './TimelineNode';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { LayoutGrid, ListTree, ArrowUp } from 'lucide-react';
import Link from 'next/link';

export default function TimelineClient({ posts }: { posts: any[] }) {
  const siteConfig=useSiteConfig();
  const reduce=useReducedMotion();
  const [ready,setReady]=useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // 🌟 默认视图模式 ('timeline' | 'card')
  const [viewMode, setViewMode] = useState<'timeline' | 'card'>('timeline');
  const [showScrollTop, setShowScrollTop] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const gridScrollRef = useRef<HTMLDivElement>(null);

  // 🌟 核心魔法 1：强制移动端为矩阵模式
  useEffect(() => {
    const enforceMobileView = () => {
      if (window.innerWidth < 768) {
        setViewMode('card');
      }
    };

    // 初始化检测
    enforceMobileView();
    setReady(true);
    // 监听窗口大小变化
    window.addEventListener('resize', enforceMobileView);
    return () => window.removeEventListener('resize', enforceMobileView);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const query = searchQuery.toLowerCase();
    return posts.filter(post =>
      post.title.toLowerCase().includes(query) ||
      (post.description && post.description.toLowerCase().includes(query))
    );
  }, [posts, searchQuery]);

  const timelinePosts = posts;

  const handleGridScroll = () => {
    if (gridScrollRef.current) {
      setShowScrollTop(gridScrollRef.current.scrollTop > 200);
    }
  };

  const scrollToTop = () => {
    if (gridScrollRef.current) {
      try {
        gridScrollRef.current.scroll({ top: 0, left: 0, behavior: reduce?'instant':'smooth' });
      } catch (error) {
        gridScrollRef.current.scrollTo(0, 0);
      }
    }
  };

  return (
    <div className="page-shell">

      <PageHeader title={siteConfig.archivesTitle} tools={          <div className="flex bg-white/50 dark:bg-slate-900/50 p-1 rounded-2xl shadow-inner shrink-0">
            <button disabled={!ready} aria-pressed={viewMode==='timeline'} onClick={() => setViewMode('timeline')} className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm transition-all duration-300 ${viewMode === 'timeline' ? 'bg-white dark:bg-slate-600 text-indigo-700 dark:text-white shadow-sm' : 'text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-white'}`}>
              <ListTree size={16} />
              <span>时间线</span>
            </button>
            <button disabled={!ready} aria-pressed={viewMode==='card'} onClick={() => setViewMode('card')} className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm transition-all duration-300 ${viewMode === 'card' ? 'bg-white dark:bg-slate-600 text-indigo-700 dark:text-white shadow-sm' : 'text-slate-700 dark:text-slate-200 hover:text-indigo-700 dark:hover:text-white'}`}>
              <LayoutGrid size={16} />
              <span>网格</span>
            </button>
          </div>} search={        <div className="relative w-full max-w-lg group" ref={searchContainerRef}>
          <input
            type="text"
            aria-label="搜索归档" placeholder="搜索文章"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsDropdownOpen(true);
            }}
            onFocus={() => setIsDropdownOpen(true)}
            className="w-full bg-white/40 dark:bg-slate-800/40 backdrop-blur-xl border border-white/40 dark:border-white/5 rounded-2xl px-6 py-4 text-slate-800 dark:text-white shadow-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition-all placeholder-slate-600 dark:placeholder-slate-300 font-medium relative z-20"
          />

          <AnimatePresence>
            {isDropdownOpen && searchQuery.trim() !== '' && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{duration:reduce?0:.16}}
                className="absolute top-full left-0 right-0 mt-3 bg-white/80 dark:bg-slate-900/90 backdrop-blur-2xl border border-slate-200/50 dark:border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden max-h-[360px] overflow-y-auto z-[100]"
              >
                {searchResults.length > 0 ? (
                  <div className="flex flex-col py-2">
                    {searchResults.map((post) => (
                      <Link prefetch={false}
                        href={`/posts/${post.slug}`}
                        key={post.slug}
                        onClick={() => setIsDropdownOpen(false)}
                        className="px-6 py-4 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 transition-colors group border-b border-slate-100/50 dark:border-slate-800/50 last:border-0 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="text-base font-bold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1 pr-4">
                            {post.title}
                          </h4>
                          <span className="date-time surface-meta shrink-0">
                            {formatArticleDate(post.date)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200 line-clamp-1 leading-relaxed">
                          {post.description}
                        </p>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="px-6 py-8 text-center text-slate-500 dark:text-slate-400 text-sm font-medium">
                    没有找到文章
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>}/>

      <AnimatePresence initial={false} mode="wait">

        {/* ================= 模式 1：网格卡片流 (手机端强制此模式) ================= */}
        {viewMode === 'card' && (
          <motion.div
            key="card-view"
            initial={reduce?false:{opacity:.86,y:5}}
            animate={{ opacity: 1, y: 0 }}
            exit={{opacity:1}}
            transition={{duration:reduce?0:.18}}
            className="relative w-full"
          >
            <style dangerouslySetInnerHTML={{ __html: `
              .cyber-scrollbar::-webkit-scrollbar { width: 8px; md:width: 12px; }
              .cyber-scrollbar::-webkit-scrollbar-track { background: rgba(99, 102, 241, 0.05); border-radius: 12px; margin-top: 20px; margin-bottom: 56px; }
              .cyber-scrollbar::-webkit-scrollbar-thumb { background: linear-gradient(180deg, #818cf8 0%, #c084fc 100%); border-radius: 12px; border: 2px solid transparent; background-clip: padding-box; }
              .fade-edges { -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 5%, black 95%, transparent 100%); mask-image: linear-gradient(to bottom, transparent 0%, black 5%, black 95%, transparent 100%); }
            `}} />

            <div
              ref={gridScrollRef}
              onScroll={handleGridScroll}
              className="h-[75vh] overflow-y-auto cyber-scrollbar pr-2 sm:pr-5 pb-10 fade-edges"
            >
              {timelinePosts.length===0&&<p className="text-center py-12">暂无文章</p>}
              <div className="grid grid-cols-1 min-[370px]:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 pt-4 pb-10">
                {timelinePosts.map((post) => (
                  <motion.div key={post.slug}>
                    <div className="bg-white/60 dark:bg-slate-800/70 backdrop-blur-xl border border-white/50 dark:border-slate-700/50 rounded-2xl md:rounded-3xl overflow-hidden shadow-lg flex flex-col h-full group relative motion-safe:hover:-translate-y-1 motion-safe:transition-transform motion-safe:duration-200">

                      <Link prefetch={false} href={`/posts/${post.slug}`} className="block flex-1 flex flex-col cursor-pointer">
                        {/* 🌟 图片高度自适应：手机变矮，电脑变高 */}
                        <div className="relative h-28 sm:h-36 md:h-40 overflow-hidden">
                          <img src={post.cover} alt={post.title} className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.025]" />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 to-transparent"></div>
                          <span className="date-time absolute bottom-2 left-2 md:bottom-3 md:left-4 text-white text-[13px] md:text-sm leading-relaxed">
                            {formatArticleDate(post.date)}
                          </span>
                        </div>

                        <div className="p-3 md:p-5 flex-1 flex flex-col">
                          <h3 className="text-[16px] md:text-lg font-semibold text-slate-800 dark:text-slate-100 mb-1 md:mb-2 line-clamp-2 transition-colors group-hover:text-indigo-500">{post.title}</h3>
                          {post.description && post.description!==post.title && <p className="text-[14px] md:text-[15px] text-slate-700 dark:text-slate-200 mb-2 line-clamp-2 leading-relaxed">{post.description}</p>}
                          <div className="flex flex-wrap gap-1 sm:gap-2 mt-auto">
                            {post.tags.map((tag: string) => (
                              <span key={tag} className="surface-meta break-all">#{tag}</span>
                            ))}
                          </div>
                        </div>
                      </Link>

                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* 火箭按钮 */}
            <AnimatePresence>
              {showScrollTop && (
                <motion.button
                  initial={reduce?false:{opacity:.7,scale:.95,y:4}}
                  transition={{duration:reduce?0:.16}}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.5, y: 10 }}
                  onClick={scrollToTop}
                  className="absolute bottom-4 -right-3 w-9 h-9 flex items-center justify-center bg-gradient-to-t from-purple-500 to-indigo-500 text-white rounded-full shadow-lg shadow-purple-500/40 hover:shadow-purple-500/60 hover:-translate-y-1 transition-all z-50 group pointer-events-auto"
                  title="回到顶部"
                >
                  <ArrowUp size={18} className="group-hover:-translate-y-1 transition-transform" />
                </motion.button>
              )}
            </AnimatePresence>

          </motion.div>
        )}

        {/* ================= 模式 2：传统时间线 (前台纯净版) ================= */}
        {viewMode === 'timeline' && (
          <motion.div
            key="timeline-view"
            initial={reduce?false:{opacity:.86,y:5}}
            animate={{ opacity: 1, y: 0 }}
            exit={{opacity:1}}
            transition={{duration:reduce?0:.18}}
            className="relative overflow-hidden p-2 md:p-10 min-h-[500px]"
          >
            <div className="absolute border-opacity-20 border-indigo-500 dark:border-indigo-400/20 h-full border-2 left-1/2 transform -translate-x-1/2 rounded-full transition-colors duration-1000"></div>

            <div className="relative z-10 flex flex-col gap-16">
              <AnimatePresence initial={false}>
                {timelinePosts.map((post, index) => (
                  <TimelineNode
                    key={post.slug}
                    post={post}
                    index={index + 1}
                  />
                ))}
              </AnimatePresence>

              {timelinePosts.length === 0 && (
                 <div className="text-center py-20 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest text-sm">
                    暂无文章
                 </div>
              )}
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}

