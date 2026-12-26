"use client";
import { useCompactMusic } from './MusicProvider';
import { useState, useEffect } from 'react';

export default function SidebarLyric() {
  const { currentSong, currentLyric, isPlaying } = useCompactMusic();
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

  return (
    <div className="music-typography bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl rounded-3xl p-6 border border-white/40 dark:border-white/10 shadow-xl transition-colors duration-700">
      <h3 className="font-black text-slate-900 dark:text-white mb-4 border-l-4 border-indigo-500 pl-2 text-sm">NOW PLAYING</h3>

      <div className="flex items-center gap-4 mb-4">
        {/* 旋转封面 */}
        <div
          className="w-12 h-12 rounded-full overflow-hidden border-2 border-white/20 shadow-md animate-[spin_6s_linear_infinite]"
          style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
        >
          <img src={currentSong.cover} className="w-full h-full object-cover" alt="cover" />
        </div>

        <div className="flex-1 overflow-hidden">
          <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{currentSong.title}</h4>
          <p className="text-xs text-slate-500 truncate">{currentSong.artist}</p>
        </div>
      </div>

      {/* 歌词打字机 */}
      <div className="bg-slate-100/50 dark:bg-slate-900/50 p-3 rounded-xl min-h-[60px] flex items-center justify-center text-center shadow-inner">
        <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
          {displayedLyric}
        </p>
      </div>

      <style>{`
      `}</style>
    </div>
  );
}