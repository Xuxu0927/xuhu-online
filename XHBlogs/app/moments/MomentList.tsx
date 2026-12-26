"use client";
import PageHeader from '@/components/PageHeader';
import PublicMasonry,{MasonryItem} from '@/components/PublicMasonry';

import { useState, useMemo, useEffect, useRef, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, MessageSquare, Clock, ChevronLeft, ChevronRight, Ghost } from 'lucide-react';
import MomentBackdrop from '@/components/MomentBackdrop';
import MomentComments from '../../components/MomentComments';
import {useSiteConfig} from '@/components/SiteConfigProvider';
import {commentsAllowed} from '@/lib/comment-policy';

function MomentContent({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const contentRef = useRef<HTMLParagraphElement>(null);
  const contentId = useId();

  useEffect(() => {
    const element = contentRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
      setHasOverflow(element.scrollHeight > lineHeight * 5 + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [content]);

  return <div>
    <p ref={contentRef} id={contentId} data-testid="moment-content" className={`text-slate-800 dark:text-slate-200 text-base leading-relaxed whitespace-pre-wrap font-medium break-words ${expanded ? '' : 'line-clamp-5'}`}>{content}</p>
    {(hasOverflow || expanded) && <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => setExpanded(value => !value)} className="mt-2 min-h-9 text-sm font-medium text-indigo-600 dark:text-indigo-400 rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 hover:underline">{expanded ? '收起' : '展开全文'}</button>}
  </div>;
}

function timeAgo(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffInSeconds < 60) return '刚刚';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} 分钟前`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} 小时前`;
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
}

export default function MomentList({ moments, authorName, avatarUrl }: any) {
  const site=useSiteConfig(),canComment=commentsAllowed('/moments',site.giscusConfig,site.commentPages);
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [lightbox, setLightbox] = useState<{ images: string[], index: number } | null>(null);

  const processedMoments = useMemo(() => {
    let result = moments ? [...moments] : [];

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      result = result.filter(m =>
        (m.content || '').toLowerCase().includes(query) ||
        (m.location || '').toLowerCase().includes(query)
      );
    }

    result.sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
    return result;
  }, [moments, searchQuery, sortOrder]);

  const nextImg = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!lightbox) return;
    setLightbox({ ...lightbox, index: (lightbox.index + 1) % lightbox.images.length });
  };

  const prevImg = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!lightbox) return;
    setLightbox({ ...lightbox, index: (lightbox.index - 1 + lightbox.images.length) % lightbox.images.length });
  };

  const renderMomentCard = (moment: any) => (
    <MasonryItem key={moment.id}><article
      data-testid="moment-card"
      id={`moment-${moment.id}`} data-moment-id={moment.id}
      className={`public-card moment-surface ${moment.images?.length?'has-background':''} flex flex-col bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl rounded-2xl shadow-lg border border-white/40 dark:border-white/10 p-5 overflow-hidden relative group w-full`}
    >
      <MomentBackdrop images={moment.images}/>
      <div className="flex items-center gap-3 mb-3 pb-3 border-b border-slate-200/50 dark:border-slate-700/50 relative">
        <div className="w-10 h-10 shrink-0 rounded-xl overflow-hidden shadow-sm border-2 border-white dark:border-slate-700">
          <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
        </div>
        <div className="flex flex-col">
          <h3 className="text-base md:text-lg font-black text-[#576b95] dark:text-[#7f99cc] tracking-wide">{authorName}</h3>
          <div className="date-time flex items-center gap-1.5 md:gap-2 text-[10px] md:text-[11px] text-slate-400 mt-0.5 md:mt-1"><Clock size={10} className="md:w-3 md:h-3" /> {timeAgo(moment.date)}</div>
        </div>
      </div>

      <MomentContent content={moment.content || ''} />

      {moment.images?.length>0&&<button type="button" className="moment-photo-link" onClick={()=>setLightbox({images:moment.images,index:0})}>查看图片{moment.images.length>1?` · ${moment.images.length} 张`:""}</button>}

      <div className="mt-4 flex items-center justify-between">
        <div className="min-w-0 flex-1 pr-2">
          {moment.location && (
            <span className="inline-flex items-center gap-1 md:gap-1.5 text-[9px] md:text-[11px] font-bold px-2 md:px-3 py-1 md:py-1.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 max-w-full truncate border border-indigo-500/10">
              {/* 🌟 就是这里！shrink-0 已经乖乖放进 className 里面了 */}
              <MapPin size={10} className="md:w-3 md:h-3 shrink-0" />
              <span className="truncate">{moment.location}</span>
            </span>
          )}
        </div>
        {canComment&&<button type="button" aria-label={openCommentId === moment.id ? '收起评论' : '展开评论'} aria-expanded={openCommentId === moment.id} onClick={() => setOpenCommentId(openCommentId === moment.id ? null : moment.id)} className={`w-10 h-10 flex items-center justify-center shrink-0 rounded-full transition-all shadow-sm ${openCommentId === moment.id ? 'bg-indigo-500 text-white shadow-indigo-500/30 rotate-12' : 'bg-white/80 dark:bg-slate-800 text-slate-400 hover:text-indigo-500 hover:bg-slate-700'}`}>
          <MessageSquare size={14} className="md:w-4 md:h-4" />
        </button>}
      </div>

      <AnimatePresence>
        {canComment&&openCommentId === moment.id && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, marginTop: 16 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl md:rounded-3xl p-4 md:p-6 border border-slate-200/50 dark:border-slate-700/50 relative shadow-inner">
              <div className="absolute -top-2 right-6 md:right-8 w-4 h-4 bg-slate-50/50 dark:bg-slate-900/50 rotate-45 border-l border-t border-slate-200/50"></div>
              <MomentComments id={moment.id} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article></MasonryItem>
  );

  return (
    <div className="page-shell flex-1 flex flex-col min-h-[85vh]">

      <PageHeader title={site.momentsTitle} tools={<div className="page-sort-controls" role="group" aria-label="说说排序"><button aria-pressed={sortOrder==='desc'} onClick={()=>setSortOrder('desc')}>最新</button><button aria-pressed={sortOrder==='asc'} onClick={()=>setSortOrder('asc')}>最早</button></div>} search={<input type="search" aria-label="搜索说说" placeholder="搜索内容或位置…" value={searchQuery} onChange={event=>setSearchQuery(event.target.value)}/>}/>


        {processedMoments.length > 0 ? (
          <PublicMasonry testId="moment-list" className="public-masonry-moments pb-32 w-full">
            {processedMoments.map(moment => renderMomentCard(moment))}
          </PublicMasonry>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-12 md:py-24 min-h-[300px] md:min-h-[450px]">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center text-center px-6 md:px-10 py-12 md:py-20 bg-white/40 dark:bg-slate-800/30 backdrop-blur-3xl rounded-[32px] md:rounded-[50px] border border-white/30 dark:border-white/10 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.1)] max-w-lg w-full mx-auto">
              <div className="w-16 h-16 md:w-24 md:h-24 bg-indigo-500/10 rounded-2xl md:rounded-3xl flex items-center justify-center mb-6 md:mb-8 relative">
                <div className="absolute inset-0 bg-indigo-500/20 blur-2xl rounded-full animate-pulse"></div>
                <Ghost size={32} className="md:w-12 md:h-12 text-indigo-500 relative z-10" strokeWidth={1.5} />
              </div>
              <h2 className="text-xl md:text-3xl font-black text-slate-900 dark:text-white mb-2 md:mb-4 tracking-tight">{searchQuery ? "没有找到相关说说" : "暂无说说"}</h2>
            </motion.div>
          </div>
        )}


      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] bg-slate-950/98 backdrop-blur-xl flex items-center justify-center cursor-pointer overflow-hidden"
            onClick={() => setLightbox(null)}
          >
            {lightbox.images.length > 1 && (
              <>
                <button className="absolute left-4 md:left-12 w-10 h-10 md:w-14 md:h-14 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-all z-50 border border-white/5 backdrop-blur-md" onClick={prevImg}><ChevronLeft size={24} className="md:w-9 md:h-9"/></button>
                <button className="absolute right-4 md:right-12 w-10 h-10 md:w-14 md:h-14 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-full text-white transition-all z-50 border border-white/5 backdrop-blur-md" onClick={nextImg}><ChevronRight size={24} className="md:w-9 md:h-9"/></button>
              </>
            )}
            <motion.div key={lightbox.index} initial={{ opacity: 0, scale: 0.9, x: 50 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.9, x: -50 }} className="relative w-full h-full flex flex-col items-center justify-center p-4 md:p-12 pointer-events-none">
              <img src={lightbox.images[lightbox.index]} className="max-w-full max-h-[75vh] md:max-h-[85vh] object-contain rounded-2xl shadow-[0_0_80px_rgba(0,0,0,0.5)] border border-white/10 pointer-events-auto" alt="fullscreen" />
              <div className="absolute bottom-8 md:bottom-10 px-4 md:px-5 py-1.5 md:py-2 rounded-full bg-white/10 backdrop-blur-md text-white/90 text-[10px] md:text-xs font-black tracking-widest border border-white/10">
                {lightbox.index + 1} / {lightbox.images.length}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}

