"use client";
import { useEffect, useState } from 'react';
import { useCompactMusic } from './MusicProvider';

export default function LyricBar() {
  const { isPlaying, currentLyric, currentSong } = useCompactMusic();
  const [displayedLyric, setDisplayedLyric] = useState("");

  useEffect(() => {
    setDisplayedLyric("");
    let i = 0;
    const targetText = currentLyric || "";
    if (!targetText) return;

    const typingInterval = setInterval(() => {
      if (i <= targetText.length) {
        setDisplayedLyric(targetText.slice(0, i));
        i++;
      } else {
        clearInterval(typingInterval);
      }
    }, 50);

    return () => clearInterval(typingInterval);
  }, [currentLyric]);

  if (!currentSong) return null;

  // 这里的波浪数据，方便循环渲染，减少代码冗余
  const waves = [
    { color: 'bg-indigo-400', delay: '0ms' },
    { color: 'bg-purple-400', delay: '200ms' },
    { color: 'bg-indigo-500', delay: '400ms' },
    { color: 'bg-purple-500', delay: '100ms' },
    { color: 'bg-indigo-300', delay: '300ms' },
  ];

  return (
    <>
      <style>{`
        /* 核心修改：让动画高度从 4px 到 28px */
        @keyframes safeWave {
          0%, 100% { height: 8px; }
          50% { height: 28px; }
        }
        .safe-wave-active {
          animation: safeWave 1s ease-in-out infinite;
        }
      `}</style>

      <div aria-label="首页歌词" className="music-typography w-full rounded-3xl bg-white/65 dark:bg-slate-950/90 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-xl shadow-slate-400/10 dark:shadow-slate-950/30 p-5 flex items-center justify-between transition-colors duration-700 group h-20">

        {/* 1. 音频波形动态部分：改用统一渲染逻辑实现过渡 */}
        <div className="flex items-end justify-center gap-[4px] h-8 w-16">
          {waves.map((wave, index) => (
            <div
              key={index}
              className={`w-1.5 rounded-t-sm transition-all duration-500 ease-out ${
                isPlaying 
                  ? `${wave.color} safe-wave-active` 
                  : 'h-1 bg-indigo-300 dark:bg-slate-600 shadow-none'
              }`}
              style={{
                animationDelay: wave.delay,
                // 当暂停时，强制回到 4px 高度
                height: isPlaying ? undefined : '4px'
              }}
            ></div>
          ))}
        </div>

        {/* 2. 歌词显示区 */}
        <div className="flex-1 px-8 flex justify-center items-center overflow-hidden">
          <p className="text-slate-800 dark:text-slate-100 text-lg font-bold tracking-widest truncate dark:drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]">
            {displayedLyric}
          </p>
        </div>

        {/* 3. 右侧音乐图标 */}
        <div className="w-16 flex justify-end">
          <svg className={`w-6 h-6 text-indigo-600 dark:text-indigo-400 transition-all duration-500 ${isPlaying ? 'animate-bounce' : 'opacity-50'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
        </div>
      </div>
    </>
  );
}
