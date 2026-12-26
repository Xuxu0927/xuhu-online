// components/LatestPostsCarousel.tsx
"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import SiteImage from './SiteImage';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {localImageVariants, resolveSiteImage} from '@/lib/site-images';

const coverSizes='(max-width: 640px) 100vw, 800px';

export default function LatestPostsCarousel({ posts }: { posts: any[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [ready,setReady]=useState(false);
  useEffect(()=>{setReady(true)},[]);
  const [requested, setRequested] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  const pendingCover = posts[requested]?.cover;

  // Only fetch the requested slide. Keep the current image, text and link together
  // until the replacement has decoded. A later selection supersedes a slow one.
  useEffect(() => {
    if (requested === currentIndex || !posts.length) return;
    let active = true;
    const image = new Image();
    const src = resolveSiteImage(pendingCover || '');
    const variants = localImageVariants(src);
    const show = () => { if (active) setCurrentIndex(requested); };
    image.sizes = coverSizes;
    if (variants) image.srcset = variants;
    image.src = src;
    image.decode().then(show, show);
    const fallback = window.setTimeout(show, 2500);
    return () => { active = false; window.clearTimeout(fallback); };
  }, [pendingCover, requested, currentIndex, posts.length]);

  useEffect(() => {
    if (reduced || focused || hovered || posts.length <= 1 || currentIndex !== requested) return;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (!document.hidden) {
        timer = window.setTimeout(() => setRequested((currentIndex + 1) % posts.length), 5000);
      }
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [reduced, focused, hovered, currentIndex, requested, posts.length]);

  if (!posts || posts.length === 0) return null;

  const currentPost = posts[currentIndex] ?? posts[0];

  return (
    <div className="latest-posts md:col-span-4 rounded-3xl bg-slate-800 border border-white/40 dark:border-white/10 shadow-xl overflow-hidden relative group min-h-[420px] h-full flex flex-col"
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>

      {/* 整个卡片的点击跳转区域 */}
      <Link prefetch={false} href={currentPost.slug === 'none' ? '#' : `/posts/${currentPost.slug}`} className="absolute inset-0 z-20 focus-visible:outline-2 focus-visible:outline-white focus-visible:-outline-offset-4" aria-label={`阅读 ${currentPost.pinned?'置顶文章 · ':''}${currentPost.title}`} />

      {/* 带有渐变交叉淡入淡出的图片背景 */}
      <AnimatePresence initial={false}>
        <motion.div
          key={currentPost.slug}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.32, ease: 'easeOut' }}
          className="absolute inset-0 z-0"
        >
          <SiteImage loading="eager" fetchPriority="high" sizes={coverSizes} src={currentPost.cover} className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]" alt="" />
        </motion.div>
      </AnimatePresence>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-slate-950/5"/>

      {/* 文本内容区 */}
      <div className="relative z-10 flex flex-col justify-end p-6 w-full mt-auto h-full pointer-events-none">
        {currentPost.formattedDate && (
          <span className="date-time mb-3 whitespace-nowrap">{currentPost.formattedDate}</span>
        )}
        <h2 className="text-2xl font-bold text-white mb-2 drop-shadow-md break-words">{currentPost.title}</h2>
        <p className="text-sm text-slate-100 line-clamp-3 drop-shadow-sm mb-6">{currentPost.description}</p>
      </div>

      {/* 底部导航小圆点 (放在可点击的 Link 层之上) */}
      {posts.length > 1 && (
        <div className="absolute bottom-2 right-5 z-30 flex">
          {posts.map((_, i) => (
            <button
              key={i} type="button" disabled={!ready}
              onClick={() => setRequested(i)}
              className="w-6 h-6 grid place-items-center rounded-full focus-visible:outline-white"
              aria-pressed={i === currentIndex}
              aria-label={`切换到第 ${i + 1} 篇文章`}
            ><span className={`h-1.5 w-2 rounded-full motion-safe:transition-[scale,background-color] motion-safe:duration-200 ${i === requested ? 'scale-x-200 bg-indigo-300' : 'bg-white/55 hover:bg-white/80'}`}/></button>
          ))}
        </div>
      )}
    </div>
  );
}
