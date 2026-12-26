"use client";
import PageHeader from '@/components/PageHeader';

import { useEffect, useRef, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, Repeat, Shuffle, RefreshCcw, ListMusic, Mic2, Disc3, Volume2, VolumeX, Search, X, MessageSquare } from 'lucide-react';
import Navbar from '../../components/Navbar';
import PageTransition from '../../components/PageTransition';
import { useMusic } from '../../components/music/MusicProvider';
import Comments from '../../components/Comments';
import {useSiteConfig} from '@/components/SiteConfigProvider';
import {commentsAllowed} from '@/lib/comment-policy';
export default function MusicClient() {
  const siteConfig=useSiteConfig();
  const reduceMotion=useReducedMotion();
  const {
    playlist, currentSong, isPlaying, progress, currentTime, duration, currentLyric,
    isLoading, playerReady, prepareTrack, buffering, togglePlay, nextSong, prevSong, handleSeek,
    playSong, currentIndex, lyrics:parsedLyrics=[], lyricIndex:activeLyricIndex=-1,
    listError, retryList, playbackError, lyricError, retryLyrics,
    playMode, togglePlayMode,
    volume, setVolume, isMuted, toggleMute
  } = useMusic();

  const lyricContainerRef = useRef<HTMLDivElement>(null);
  const activeLyricRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<'lyrics' | 'playlist'>('lyrics');
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const manualUntil=useRef(0);
  const browseLyrics=()=>{manualUntil.current=Date.now()+4000;};
  useEffect(()=>{manualUntil.current=0;},[currentSong?.src,activeTab]);
  useEffect(() => {
    const container=lyricContainerRef.current;
    if(!container||activeTab!=='lyrics')return;
    let timer:ReturnType<typeof setTimeout>;
    const center=()=>{
      clearTimeout(timer);
      if(document.hidden)return;
      const delay=manualUntil.current-Date.now();
      if(delay>0){timer=setTimeout(center,delay);return;}
      const item=activeLyricRef.current;
      const top=item?item.offsetTop-(container.clientHeight-item.offsetHeight)/2:0;
      container.scrollTo({top,behavior:!item||window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    };
    center();
    document.addEventListener('visibilitychange',center);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',center)};
  }, [activeLyricIndex,activeTab,currentSong?.src,parsedLyrics]);

  const formatTime = (time: number) => {
    if (!time || isNaN(time)) return "0:00";
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getPlayModeIcon = () => {
    switch (playMode) {
      case 'loop': return <Repeat size={18} className="text-slate-700 dark:text-slate-200 hover:text-indigo-500 md:w-5 md:h-5" />;
      case 'single': return <RefreshCcw size={18} className="text-indigo-500 md:w-5 md:h-5" />;
      case 'random': return <Shuffle size={18} className="text-slate-700 dark:text-slate-200 hover:text-indigo-500 md:w-5 md:h-5" />;
      default: return <Repeat size={18} className="text-slate-500 md:w-5 md:h-5" />;
    }
  };

  // Only refresh the long panels on a new lyric line, selection or filter change.
  const lyricRows = useMemo(() => activeTab==='lyrics' ? parsedLyrics.map((line, index) => {
                                const isActive = index === activeLyricIndex;
                                return (
                                  <div key={index} ref={isActive ? activeLyricRef : null}
                                    className="lyric-row" data-active={isActive}>
                                    <p><button type="button" aria-current={isActive?'true':undefined}
                                      disabled={line.time<0||duration<=0}
                                      onClick={()=>{manualUntil.current=0;handleSeek({target:{value:String((line.time/duration)*100)}} as React.ChangeEvent<HTMLInputElement>)}}>
                                      {line.text}
                                    </button></p>
                                  </div>
                                );
                              }) : null,
    [activeTab,parsedLyrics,activeLyricIndex,duration,handleSeek]);
  const songRows = useMemo(() => {
    if(activeTab!=='playlist')return null;
    const query=searchQuery.trim().toLowerCase();
    return playlist.map((song,originalIndex) => {
                          if(query && !(song.title+' '+song.artist).toLowerCase().includes(query))return null;
                          const isPlayingThis = (originalIndex === currentIndex);
                          return (
                            <motion.button type="button" initial={reduceMotion?false:{opacity:0.75,y:4}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.16}} key={song.id+"-"+originalIndex} onClick={() => playSong(originalIndex)} className={`group w-full text-left flex items-center justify-between p-3 md:p-4 rounded-xl md:rounded-2xl cursor-pointer transition-all border ${isPlayingThis ? 'bg-white/60 dark:bg-slate-700/80 shadow-md border-indigo-500/30' : 'border-transparent hover:bg-white/30 dark:hover:bg-slate-700/40'}`}>
                              <div className="flex items-center gap-3 md:gap-4 w-[85%]">
                                <div className="relative w-10 h-10 md:w-12 md:h-12 shrink-0 rounded-lg md:rounded-xl overflow-hidden shadow-sm">
                                  <img loading="lazy" decoding="async" src={song.cover} alt="" className="w-full h-full object-cover" />
                                  {isPlayingThis && isPlaying && <div className="absolute inset-0 bg-black/40 flex items-center justify-center backdrop-blur-[1px]"><div className="flex gap-[3px] items-end h-2 md:h-3"><span className="w-0.5 bg-white rounded-full motion-safe:animate-[bounce_1s_infinite_0ms]" /><span className="w-0.5 bg-white rounded-full motion-safe:animate-[bounce_1s_infinite_200ms]" /><span className="w-0.5 bg-white rounded-full motion-safe:animate-[bounce_1s_infinite_400ms]" /></div></div>}
                                </div>
                                <div className="flex flex-col truncate"><span className={`text-sm md:text-[15px] font-semibold truncate ${isPlayingThis ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-800 dark:text-slate-200'}`}>{song.title}</span><span className="text-[13px] font-medium text-slate-700 dark:text-slate-200 truncate mt-0.5">{song.artist}</span></div>
                              </div>
                            </motion.button>
                          );
                        });
  },[activeTab,searchQuery,playlist,currentIndex,isPlaying,playSong,reduceMotion]);

  if (isLoading || !currentSong) {
    return (
      <div className="min-h-screen relative pb-32 flex flex-col">
        <Navbar />
        <div className="page-shell music-typography">
          <PageHeader title={siteConfig.musicTitle}/>
          <div role="status" className="min-h-72 flex flex-col items-center justify-center gap-4">
            <Disc3 size={44} className={isLoading?'motion-safe:animate-spin':''}/>
            <span>{isLoading?'正在加载音乐…':listError?'暂时无法加载歌单':'暂无可播放音乐'}</span>
            {!isLoading&&listError&&<button className="rounded-full bg-indigo-600 text-white px-5 py-2" onClick={retryList}>重新加载</button>}
          </div>
        </div>
      </div>
    );
  }

  const songCover=currentSong.cover;

  return (
    <div className="min-h-screen relative pb-10 flex flex-col">
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute inset-[-10%] bg-cover bg-center transition-all duration-1000 blur-[50px] opacity-40 dark:opacity-20 saturate-150" style={{ backgroundImage: `url(${songCover})` }} />
        <div className="absolute inset-0 bg-white/40 dark:bg-black/40 backdrop-blur-sm" />
      </div>

      <Navbar />

      <PageTransition>
        <div className="page-shell music-typography">
          <PageHeader title={siteConfig.musicTitle}/>

          <div className="flex flex-col md:grid md:grid-cols-12 gap-6 md:gap-8 w-full md:items-stretch md:h-[calc(100vh-320px)] md:min-h-[600px] md:max-h-[720px]">

            {/* ====== 左侧/顶部：播放控制台 ====== */}
            <div className="md:col-span-5 flex flex-col bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 rounded-[32px] shadow-2xl p-5 lg:p-7 xl:p-10 relative overflow-hidden motion-safe:transition-colors motion-safe:duration-300 shrink-0 min-h-[460px] sm:min-h-[500px] md:min-h-0">

              <div className="player-artwork min-h-0 flex-1 flex flex-col items-center justify-center relative z-10 w-full py-4 md:py-0">
                <div className="disc-slot relative w-40 h-40 sm:w-48 sm:h-48 lg:w-64 lg:h-64 flex-shrink-0 aspect-square mb-6 md:mb-10 flex items-center justify-center">
                   <div className={`absolute inset-0 m-auto w-[85%] h-[85%] bg-indigo-500/25 blur-[35px] rounded-full transition-all duration-1000 z-0 ${isPlaying ? 'opacity-90 scale-105' : 'opacity-20 scale-100'}`}></div>
                   <div className="absolute inset-0 m-auto w-[90%] h-[90%] rounded-full shadow-[0_0_40px_-5px_rgba(99,102,241,0.4)] z-0"></div>
                   <motion.div className={`absolute inset-0 w-full h-full rounded-full border-[4px] md:border-[6px] border-white/80 dark:border-slate-600/80 shadow-2xl overflow-hidden transition-transform duration-700 z-10 rotating-disc ${isPlaying ? 'scale-100' : 'scale-95'}`}
                     style={{ animationPlayState: isPlaying&&!buffering ? 'running' : 'paused' }}>
                     <img src={songCover} alt="cover" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                     <div className="absolute inset-0 m-auto w-10 h-10 md:w-12 md:h-12 bg-white/90 dark:bg-slate-800/90 backdrop-blur-md rounded-full z-30 shadow-inner border border-slate-300 dark:border-slate-700"></div>
                     <div className="absolute inset-0 z-20 rounded-full pointer-events-none opacity-20" style={{ background: 'conic-gradient(from 0deg, transparent, rgba(255,255,255,0.4), transparent, rgba(255,255,255,0.4), transparent)' }}></div>
                   </motion.div>
                </div>
                <div key={currentSong.id} className="track-change w-full text-center px-2 md:px-4 mb-2 md:mb-6">
                  <h2 className="text-lg md:text-xl lg:text-2xl font-semibold text-slate-900 dark:text-white truncate drop-shadow-sm tracking-tight">{currentSong.title}</h2>
                  <h2 className="text-sm md:text-base font-medium text-slate-700 dark:text-slate-200 truncate mt-1 md:mt-2 tracking-normal">{currentSong.artist}</h2>
                </div>
              </div>

              <div className="w-full mt-auto relative z-20">
                {playbackError&&<div role="status" className="text-sm text-center mb-2">音频暂时无法播放，<button onClick={togglePlay} className="underline">重试</button></div>}
                <div className="w-full flex flex-col gap-1.5 mb-6 md:mb-8 px-1 md:px-3">
                  <input aria-label="播放进度" type="range" min="0" max="100" value={progress || 0} onChange={handleSeek} className="w-full h-1 md:h-1.5 rounded-full appearance-none cursor-pointer" style={{ background: `linear-gradient(to right, #4f46e5 ${progress}%, rgba(0, 0, 0, 0.15) 0)` }} />
                  <div className="flex justify-between text-[13px] font-medium text-slate-700 dark:text-slate-200 tabular-nums"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>
                </div>
                <div className="player-controls w-full flex items-center justify-between">
                  <button disabled={!playerReady} aria-label={'切换播放模式，当前为'+(playMode==='random'?'随机播放':playMode==='single'?'单曲循环':'列表循环')} onClick={togglePlayMode} className="p-2 transition-transform hover:scale-110">{getPlayModeIcon()}</button>
                  <div className="flex items-center gap-2 md:gap-1 lg:gap-3 xl:gap-6">
                    <button disabled={!playerReady} aria-label="上一首歌曲" onClick={prevSong} className="p-2 text-slate-700 dark:text-slate-300 hover:text-indigo-500 transition-transform hover:scale-110"><SkipBack size={24} className="md:w-7 md:h-7" fill="currentColor" /></button>
                    <button disabled={!playerReady} aria-label={isPlaying?'暂停音乐':'播放音乐'} onPointerEnter={prepareTrack} onFocus={prepareTrack} onPointerDown={prepareTrack} aria-busy={buffering} onClick={togglePlay} className="player-action w-14 h-14 lg:w-16 lg:h-16 xl:w-20 xl:h-20 flex items-center justify-center bg-indigo-500 text-white rounded-full hover:scale-105 shadow-xl shadow-indigo-500/40">
                      {isPlaying ? <Pause size={28} className="md:w-8 md:h-8" fill="currentColor" /> : <Play size={28} className="md:w-8 md:h-8 ml-1" fill="currentColor" />}
                    </button>
                    <button disabled={!playerReady} aria-label="下一首歌曲" onClick={nextSong} className="p-2 text-slate-700 dark:text-slate-300 hover:text-indigo-500 transition-transform hover:scale-110"><SkipForward size={24} className="md:w-7 md:h-7" fill="currentColor" /></button>
                  </div>
                  <div className="relative flex items-center"
                    onMouseLeave={e=>{if(!e.currentTarget.querySelector('input:focus'))setShowVolumeSlider(false)}}
                    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setShowVolumeSlider(false)}}
                    onKeyDown={e=>{
                      if(e.key==='Escape'){
                        setShowVolumeSlider(false);
                        e.currentTarget.querySelector('button')?.focus();
                      }
                    }}>
                    <button disabled={!playerReady} aria-label="调节音量" aria-expanded={showVolumeSlider} onClick={() => setShowVolumeSlider(!showVolumeSlider)} onDoubleClick={toggleMute} className={`p-2 rounded-full motion-safe:transition-colors ${showVolumeSlider ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-700 dark:text-slate-200 hover:text-indigo-500'}`}>{isMuted || volume === 0 ? <VolumeX size={18} className="md:w-5 md:h-5"/> : <Volume2 size={18} className="md:w-5 md:h-5" />}</button>
                    <AnimatePresence>
                      {showVolumeSlider && (
                        <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:reduceMotion?0:.15}} className="absolute z-10 bottom-full right-0 flex items-center bg-white/95 dark:bg-slate-800/95 shadow-md rounded-full px-3 py-3 border border-white/20">
                          <input aria-label="音量" type="range" min="0" max="1" step="0.01" value={isMuted ? 0 : (volume || 0)} onChange={(e) => setVolume && setVolume(Number(e.target.value))} className="w-24 h-1 appearance-none rounded-full cursor-pointer" style={{ background: `linear-gradient(to right, #4f46e5 ${(volume || 0) * 100}%, rgba(0, 0, 0, 0.15) 0)` }} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            </div>

            {/* ====== 右侧/底部：歌词与歌单面板 ====== */}
            <div className="md:col-span-7 flex flex-col bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 rounded-[32px] shadow-2xl relative transition-colors duration-700 overflow-hidden h-[450px] md:h-auto shrink-0">
              <div className="flex items-center justify-center gap-1 p-1 mt-4 md:mt-6 mx-auto bg-white/50 dark:bg-slate-900/50 rounded-full shadow-inner border border-white/40 w-48 md:w-64 z-20 shrink-0">
                <button onClick={() => setActiveTab('lyrics')} className={`flex-1 py-1.5 md:py-2 rounded-full font-semibold text-sm transition-colors ${activeTab === 'lyrics' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-700 dark:text-slate-200'}`}>歌词</button>
                <button onClick={() => setActiveTab('playlist')} className={`flex-1 py-1.5 md:py-2 rounded-full font-semibold text-sm transition-colors ${activeTab === 'playlist' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-700 dark:text-slate-200'}`}>歌单</button>
              </div>

              <div className="flex-1 relative mt-2 flex flex-col overflow-hidden">
                {activeTab === 'lyrics' && (
                  <div className="absolute inset-0 flex flex-col h-full animate-in fade-in duration-300">
                    <div ref={lyricContainerRef} onWheel={browseLyrics} onTouchMove={browseLyrics} onKeyDown={browseLyrics} className="h-full overflow-y-auto no-scrollbar relative px-4 md:px-6 lyric-mask-container">
                        <div className="lyric-flow flex flex-col gap-3 md:gap-4 text-center lg:px-10">
                            {parsedLyrics.length > 0 ? lyricRows : (
                              <div className="h-full flex items-center justify-center">
                                 <div className="flex flex-col items-center gap-3 md:gap-4">
                                    {lyricError&&<button className="underline" onClick={retryLyrics}>重新加载歌词</button>}
                                    <p className="text-base md:text-xl font-bold text-indigo-500">{currentLyric || "暂无歌词"}</p>
                                 </div>
                              </div>
                            )}
                        </div>
                    </div>
                  </div>
                )}
                {activeTab === 'playlist' && (
                  <div className="absolute inset-0 px-4 md:px-8 pb-4 md:pb-8 pt-2 md:pt-4 animate-in fade-in duration-300 flex flex-col">
                    <input type="search" aria-label="搜索歌单" placeholder="搜索歌曲或歌手" value={searchQuery} onChange={event=>setSearchQuery(event.target.value)} className="rounded-xl px-4 py-2 mb-2 bg-white/45 dark:bg-slate-900/40"/>
                    {songRows&&!songRows.some(Boolean)&&<p className="text-sm text-center py-5">没有匹配的歌曲</p>}
                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 flex flex-col gap-2 md:gap-2.5">
                      <AnimatePresence mode='popLayout'>
                        {songRows}
                      </AnimatePresence>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ====== 留言板 ====== */}
          {commentsAllowed('/music',siteConfig.giscusConfig,siteConfig.commentPages) && <div className="mt-8 md:mt-12 mb-20 bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl rounded-[32px] md:rounded-[40px] shadow-2xl border border-white/40 dark:border-white/10 overflow-hidden transition-colors duration-700 relative">
             <div className="px-5 sm:px-8 md:px-16 py-8 md:py-12 relative">
                <div className="flex items-center gap-3 mb-6 md:mb-8 border-b border-slate-300/50 dark:border-slate-700 pb-4 md:pb-6">
                   <div className="w-10 h-10 md:w-12 md:h-12 rounded-xl md:rounded-2xl bg-indigo-500/10 flex items-center justify-center"><MessageSquare className="text-indigo-500 w-5 h-5 md:w-6 md:h-6" /></div>
                   <div><h3 className="text-xl md:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">乐迷留言板</h3></div>
                </div>
                <div className="relative"><Comments /></div>
             </div>
          </div>}
        </div>
      </PageTransition>

      <style jsx global>{`

        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        .lyric-mask-container {
          -webkit-mask-image: linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%);
          mask-image: linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%);
        }
      `}</style>
    </div>
  );
}

