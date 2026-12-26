"use client";
import {useSiteData} from "@/components/SiteConfigProvider";
import type {UploadedMusicTrack} from '@/lib/content';

import { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo, ReactNode } from 'react';


import {parseLyrics as parseLrc,activeLyricIndex} from '@/lib/lyrics';

// 🌟 1. 扩充 Context 类型，加入 MusicPage 需要的所有属性
type PlayMode = 'loop' | 'single' | 'random';
type Song={id:string;title:string;artist:string;cover:string;src:string;lyrics:{time:number;text:string}[];lrc?:string;lyric?:string;pic?:string;name?:string;author?:string};
const FALLBACK_COVER='/images/site/avatar.webp';
function safeMediaUrl(value:unknown):value is string {
  if(typeof value!=='string'||/[\s\\]/.test(value))return false;
  if(value.startsWith('/')&&!value.startsWith('//'))return !value.split('/').some(segment=>segment==='.'||segment==='..');
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
}
function localSongs(tracks:UploadedMusicTrack[]):Song[]{
  return (Array.isArray(tracks)?tracks:[]).filter(track=>track&&safeMediaUrl(track.url)).map(track=>({id:track.id,title:track.title||'未知歌曲',artist:track.artist||'未知歌手',cover:safeMediaUrl(track.cover)?track.cover:FALLBACK_COVER,src:track.url,lyric:track.lyric||'',lyrics:parseLrc(track.lyric||'')}));
}

interface MusicContextType {
  playlist: Song[];
  currentIndex: number;
  currentSong: Song|undefined;
  isPlaying: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  currentLyric: string;
  isLoading: boolean;
  volume: number;
  isMuted: boolean;
  playMode: PlayMode;

  togglePlay: () => void;
  nextSong: () => void;
  prevSong: () => void;
  handleSeek: (e: React.ChangeEvent<HTMLInputElement>) => void;
  playSong: (index: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  togglePlayMode: () => void;
}

const MusicContext = createContext<MusicContextType | null>(null);
type CompactMusicState = Pick<MusicContextType, 'currentSong' | 'isPlaying' | 'currentLyric' | 'isLoading' | 'togglePlay' | 'nextSong'>;
const CompactMusicContext = createContext<CompactMusicState | null>(null);

export function MusicProvider({ children }: { children: ReactNode }) {
  const siteConfig=useSiteData().config;

  const [playlist, setPlaylist] = useState<Song[]>(()=>localSongs(siteConfig.uploadedMusic));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [lyrics, setLyrics] = useState<{ time: number; text: string }[]>([]);
  const [currentLyric, setCurrentLyric] = useState("正在加载音乐…");
  const [isLoading, setIsLoading] = useState(()=>!playlist.length&&siteConfig.cloudMusicIds.length>0);

  // 🌟 2. 新增音量和播放模式状态
  const [volume, setVolumeState] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>('loop');

  const audioRef = useRef<HTMLAudioElement>(null);
  const userSelected=useRef(false);
  const musicSettings=useMemo(()=>JSON.stringify([siteConfig.cloudMusicIds,siteConfig.uploadedMusic]),[siteConfig.cloudMusicIds,siteConfig.uploadedMusic]);
  const currentSong = playlist[currentIndex];

  useEffect(() => {
    let isMounted = true;
    const local=localSongs(siteConfig.uploadedMusic);
    userSelected.current=false;
    setPlaylist(local);setCurrentIndex(local.length?Math.floor(Math.random()*local.length):0);setIsPlaying(false);
    setIsLoading(!local.length&&siteConfig.cloudMusicIds.length>0);
    const fetchMusicData = async () => {
      try {
        const res = await fetch(`/api/music?ids=${encodeURIComponent(siteConfig.cloudMusicIds.join(','))}`,{signal:AbortSignal.timeout(10000)});
        if(!res.ok)throw new Error('Music service unavailable');
        const rawResults = await res.json();

        const mergedPlaylist = (Array.isArray(rawResults)?rawResults:[])
          .filter((song: any) => song && safeMediaUrl(song.url) && !song.error)
          .map((song: any) => ({
            id: String(song.id || song.url),
            title: song.name || '未知歌曲',
            artist: song.artist || song.author || '未知歌手',
            cover: safeMediaUrl(song.cover || song.pic)?(song.cover || song.pic):FALLBACK_COVER,
            src: song.url,
            lyrics: typeof song.lrc==='string' ? parseLrc(song.lrc) : []
          }));

        if (isMounted) {
          setPlaylist([...local,...mergedPlaylist]);
          if(!userSelected.current)setCurrentIndex(local.length+mergedPlaylist.length?Math.floor(Math.random()*(local.length+mergedPlaylist.length)):0);
          if (!local.length&&!mergedPlaylist.length) setCurrentLyric("暂无可播放音乐");
          setIsLoading(false);
        }
      } catch {
        if (isMounted) { if(!local.length)setCurrentLyric("音乐服务暂时不可用");setIsLoading(false); }
      }
    };

    if (siteConfig.cloudMusicIds?.length > 0) fetchMusicData();
    else setIsLoading(false);

    return () => { isMounted = false; };
  }, [musicSettings]);

  useEffect(() => {
    setLyrics(currentSong?.lyrics||[]);
    const first=currentSong?.lyrics[0];
    setCurrentLyric(first?(first.time>0?'前奏':first.text):(currentSong?"暂无歌词":"暂无可播放音乐"));
    setCurrentTime(0);setDuration(0);setProgress(0);
  }, [currentSong?.src,currentSong?.lyrics]);

  useEffect(()=>{
    const audio=audioRef.current;
    if(!audio||!currentSong)return;
    let active=true;
    if(isPlaying)audio.play().catch(()=>{if(active)setIsPlaying(false);});
    else audio.pause();
    return ()=>{active=false;};
  },[currentSong?.src,isPlaying]);

  // 🌟 4. 同步音量到 audio 元素
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted,currentSong?.src]);

  const togglePlay = useCallback(() => {
    userSelected.current=true;
    if (currentSong&&audioRef.current) {
      if (isPlaying) audioRef.current.pause();
      else audioRef.current.play().catch(() => setIsPlaying(false));
      setIsPlaying(!isPlaying);
    }
  }, [currentSong, isPlaying]);

  // 🌟 5. 重写 nextSong，加入对随机模式的处理
  const nextSong = useCallback(() => {
    userSelected.current=true;
    if(!playlist.length)return;
    if (playMode === 'random') {
      setCurrentIndex(Math.floor(Math.random() * playlist.length));
    } else {
      setCurrentIndex((prev) => (prev + 1) % playlist.length);
    }
  }, [playlist.length, playMode]);

  const prevSong = () => {
    userSelected.current=true;
    if(!playlist.length)return;
    if (playMode === 'random') {
      setCurrentIndex(Math.floor(Math.random() * playlist.length));
    } else {
      setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
    }
  };

  // 🌟 6. 暴露直接播放指定歌曲的方法
  const playSong = (index: number) => {
    if(!Number.isInteger(index)||index<0||index>=playlist.length)return;
    userSelected.current=true;
    setCurrentIndex(index);
    if(index===currentIndex)audioRef.current?.play().catch(()=>setIsPlaying(false));
    if (!isPlaying) setIsPlaying(true); // 保证切歌后自动播放
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const { currentTime, duration } = audioRef.current;
      setCurrentTime(currentTime);
      const finiteDuration=Number.isFinite(duration)?duration:0;
      setDuration(finiteDuration);
      setProgress(finiteDuration>0?(currentTime/finiteDuration)*100:0);

      if (lyrics.length > 0) {
        const index=activeLyricIndex(lyrics,currentTime);
        const text=index>=0?lyrics[index].text:lyrics[0].time<0?lyrics[0].text:'前奏';
        if(text!==currentLyric)setCurrentLyric(text);
      }
    }
  };

  // 🌟 7. 处理歌曲结束
  const handleEnded = () => {
    if (playMode === 'single' && audioRef.current) {
       audioRef.current.currentTime = 0;
       audioRef.current.play().catch(()=>setIsPlaying(false));
    } else if(playlist.length===1&&audioRef.current) {
       audioRef.current.currentTime=0;
       audioRef.current.play().catch(()=>setIsPlaying(false));
    } else {
       nextSong();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newProgress = Math.min(100,Math.max(0,Number(e.target.value)));
    if(!Number.isFinite(newProgress))return;
    setProgress(newProgress);
    if (audioRef.current && Number.isFinite(audioRef.current.duration)&&audioRef.current.duration>0) {
      audioRef.current.currentTime = (newProgress / 100) * audioRef.current.duration;
    }
  };

  const setVolume = (val: number) => {
    if(!Number.isFinite(val))return;
    setVolumeState(Math.min(1,Math.max(0,val)));
    if (isMuted && val > 0) setIsMuted(false);
  };

  const toggleMute = () => setIsMuted(!isMuted);

  const togglePlayMode = () => {
    setPlayMode(prev => {
      if (prev === 'loop') return 'single';
      if (prev === 'single') return 'random';
      return 'loop';
    });
  };


  const compactState = useMemo(() => ({currentSong, isPlaying, currentLyric, isLoading, togglePlay, nextSong}),
    [currentSong, isPlaying, currentLyric, isLoading, togglePlay, nextSong]);

  return (
    <MusicContext.Provider value={{
        playlist, currentIndex, currentSong, isPlaying, progress, currentTime, duration, currentLyric, isLoading,
        volume, isMuted, playMode, // 暴露新状态
        togglePlay, nextSong, prevSong, handleSeek,
        playSong, setVolume, toggleMute, togglePlayMode // 暴露新方法
    }}>
      <CompactMusicContext.Provider value={compactState}>{children}</CompactMusicContext.Provider>
      {currentSong && (
        <audio
          ref={audioRef}
          src={currentSong.src}
          preload={isPlaying ? 'metadata' : 'none'}
          onError={()=>{setIsPlaying(false);setCurrentLyric('音频暂时无法播放');}}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded} // 使用我们重写的结束处理
          onLoadedMetadata={handleTimeUpdate}
        />
      )}
    </MusicContext.Provider>
  );
}

export const useMusic = () => {
  const context = useContext(MusicContext);
  if (!context) throw new Error("useMusic must be used within MusicProvider");
  return context;
};

export function useCompactMusic() {
  const context = useContext(CompactMusicContext);
  if (!context) throw new Error('useCompactMusic must be used within MusicProvider');
  return context;
}
