"use client";
import {useSiteData} from "@/components/SiteConfigProvider";
import {usePathname} from 'next/navigation';
import {playbackSource,canPrepareTrack} from '@/lib/track-start';
import './playback.css';
import {useSongLyrics} from './useSongLyrics';

import { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo, ReactNode } from 'react';


import {activeLyricIndex,type LyricLine} from '@/lib/lyrics';

// 🌟 1. 扩充 Context 类型，加入 MusicPage 需要的所有属性
type PlayMode = 'loop' | 'single' | 'random';
type Song={id:string;title:string;artist:string;cover:string;src:string;lyricUrl:string};
const FALLBACK_COVER='/images/site/avatar.webp';
function safeMediaUrl(value:unknown):value is string {
  if(typeof value!=='string'||/[\s\\]/.test(value))return false;
  if(value.startsWith('/')&&!value.startsWith('//'))return !value.split('/').some(segment=>segment==='.'||segment==='..');
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password;}catch{return false;}
}
function localSongs(tracks:ReturnType<typeof useSiteData>['config']['uploadedMusic']):Song[]{
  return (Array.isArray(tracks)?tracks:[]).filter(track=>track&&safeMediaUrl(track.url)).map(track=>({id:track.id,title:track.title||'未知歌曲',artist:track.artist||'未知歌手',cover:safeMediaUrl(track.cover)?track.cover:FALLBACK_COVER,src:playbackSource(track.url),lyricUrl:track.lyricVersion?'/api/music/lyrics?track='+encodeURIComponent(track.id)+'&v='+track.lyricVersion:''}));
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
  lyrics: LyricLine[];
  lyricIndex: number;
  lyricError: boolean;
  retryLyrics: () => void;
  playbackError: boolean;
  listError: boolean;
  retryList: () => void;
  isLoading: boolean;
  volume: number;
  isMuted: boolean;
  playMode: PlayMode;

  prepareTrack: () => void;
  buffering: boolean;
  playerReady: boolean;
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
type CompactMusicState = Pick<MusicContextType, 'currentSong' | 'isPlaying' | 'currentLyric' | 'isLoading' | 'togglePlay' | 'nextSong' | 'prepareTrack' | 'buffering'>;
const CompactMusicContext = createContext<CompactMusicState | null>(null);

export function MusicProvider({ children }: { children: ReactNode }) {
  const siteConfig=useSiteData().config;

  const [playlist, setPlaylist] = useState<Song[]>(()=>localSongs(siteConfig.uploadedMusic));
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [listError,setListError]=useState(false);
  const [playbackError,setPlaybackError]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [initialized,setInitialized]=useState(false);
  const pathname=usePathname();
  const [isLoading, setIsLoading] = useState(()=>!playlist.length&&siteConfig.cloudMusicIds.length>0);

  // 🌟 2. 新增音量和播放模式状态
  const [volume, setVolumeState] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>('loop');

  const audioRef = useRef<HTMLAudioElement>(null);
  const playRequest=useRef(0);
  const [buffering,setBuffering]=useState(false);
  const [prepared,setPrepared]=useState('');
  const [selecting,setSelecting]=useState(true);
  const userSelected=useRef(false);
  const musicSettings=useMemo(()=>JSON.stringify([siteConfig.cloudMusicIds,siteConfig.uploadedMusic]),[siteConfig.cloudMusicIds,siteConfig.uploadedMusic]);
  const currentSong = playlist[currentIndex];
  const source=currentSong?.src;
  const prepareTrack=useCallback(()=>{
    if(!initialized || !source || document.hidden || !canPrepareTrack(source,navigator))return;
    setPrepared(source);
  },[source,initialized]);

  // Only the dedicated player primes the selected song on entry. Elsewhere
  // the same audio element waits for a gesture on its playback control.
  useEffect(()=>{
    if(pathname!='/music'||selecting||isPlaying)return;
    prepareTrack();
    document.addEventListener('visibilitychange',prepareTrack);
    return ()=>document.removeEventListener('visibilitychange',prepareTrack);
  },[pathname,selecting,isPlaying,prepareTrack]);

  const showLyrics=initialized&&(isPlaying||pathname==='/'||pathname==='/music');
  const {lines:lyrics,waiting,failed:lyricError,retry:retryLyrics}=useSongLyrics(currentSong?.lyricUrl||'',showLyrics);
  const lyricIndex=activeLyricIndex(lyrics,currentTime);
  const currentLyric=playbackError?'音频暂时无法播放':lyricError?'歌词加载失败':waiting?'正在加载歌词…':
    lyrics.length?(lyricIndex>=0?lyrics[lyricIndex].text:lyrics[0].time<0?lyrics[0].text:'前奏'):
    currentSong?.lyricUrl&&!showLyrics?'播放后显示歌词':'暂无歌词';

  useEffect(() => {
    let isMounted = true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    const local=localSongs(siteConfig.uploadedMusic);
    userSelected.current=false;
    setInitialized(true);setListError(false);setPlaybackError(false);
    const initialIndex=local.length?Math.floor(Math.random()*local.length):0;
    const first=local[initialIndex]?.src;
    // Set src and preload in the same render once the choice is final.
    if(pathname==='/music'&&!siteConfig.cloudMusicIds.length&&first&&!document.hidden&&canPrepareTrack(first,navigator)){
      setPrepared(first);
    }
    setPlaylist(local);setCurrentIndex(initialIndex);setIsPlaying(false);
    setIsLoading(!local.length&&siteConfig.cloudMusicIds.length>0);
    const fetchMusicData = async () => {
      try {
        const res = await fetch(`/api/music?ids=${encodeURIComponent(siteConfig.cloudMusicIds.join(','))}&metadata=1`,{signal:controller.signal});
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
            lyricUrl:/^\d{1,20}$/.test(song.id)?'/api/music/lyrics?cloud='+song.id:''
          }));

        if (isMounted) {
          setPlaylist([...local,...mergedPlaylist]);
          if(!userSelected.current)setCurrentIndex(local.length+mergedPlaylist.length?Math.floor(Math.random()*(local.length+mergedPlaylist.length)):0);
          if (!local.length&&!mergedPlaylist.length) setListError(true);
          setIsLoading(false);
        }
      } catch {
        if (isMounted) { if(!local.length)setListError(true);setIsLoading(false); }
      }
    };

    if (siteConfig.cloudMusicIds?.length > 0) {
      setSelecting(true);
      void fetchMusicData().finally(()=>{clearTimeout(timeout);if(isMounted)setSelecting(false)});
    } else {clearTimeout(timeout);setSelecting(false);setIsLoading(false);}

    return () => { isMounted=false;clearTimeout(timeout);controller.abort(); };
  }, [musicSettings,attempt]);

  useEffect(() => {
    setPlaybackError(false);
    setCurrentTime(0);setDuration(0);setProgress(0);
  }, [currentSong?.src]);

  const startAudio=useCallback((audio:HTMLAudioElement)=>{
    const request=++playRequest.current;
    if(audio.error)audio.load();
    setBuffering(true);
    // Keep the first play inside the user gesture, including on iOS.
    audio.play().catch(()=>{
      if(request!==playRequest.current || audio!==audioRef.current)return;
      setIsPlaying(false);setBuffering(false);setPlaybackError(true);
    });
  },[]);

  useEffect(()=>{
    const audio=audioRef.current;
    if(!audio||!source)return;
    if(isPlaying){
      // A different track needs to start after React has assigned its src.
      // play() clears paused synchronously, so a direct click is not replayed.
      if(audio.paused)startAudio(audio);
    }else{
      ++playRequest.current;
      audio.pause();setBuffering(false);
    }
  },[source,isPlaying,startAudio]);

  // 🌟 4. 同步音量到 audio 元素
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = isMuted ? 0 : volume;
    }
  }, [volume, isMuted,currentSong?.src]);

  const togglePlay = useCallback(() => {
    userSelected.current=true;
    const audio=audioRef.current;
    if(!currentSong||!audio)return;
    setPlaybackError(false);
    if(isPlaying){
      ++playRequest.current;
      audio.pause();setBuffering(false);
    }else startAudio(audio);
    setIsPlaying(!isPlaying);
  }, [currentSong,isPlaying,startAudio]);

  // 🌟 5. 重写 nextSong，加入对随机模式的处理
  const nextSong = useCallback(() => {
    userSelected.current=true;
    if(!playlist.length)return;
    if(playlist.length>1)++playRequest.current;
    if (playMode === 'random') {
      setCurrentIndex(prev=>(prev+1+Math.floor(Math.random()*Math.max(1,playlist.length-1)))%playlist.length);
    } else {
      setCurrentIndex((prev) => (prev + 1) % playlist.length);
    }
  }, [playlist.length, playMode]);

  const prevSong = () => {
    userSelected.current=true;
    if(!playlist.length)return;
    if(playlist.length>1)++playRequest.current;
    if (playMode === 'random') {
      setCurrentIndex(prev=>(prev+1+Math.floor(Math.random()*Math.max(1,playlist.length-1)))%playlist.length);
    } else {
      setCurrentIndex((prev) => (prev - 1 + playlist.length) % playlist.length);
    }
  };

  // 🌟 6. 暴露直接播放指定歌曲的方法
  const playSong = useCallback((index: number) => {
    if(!Number.isInteger(index)||index<0||index>=playlist.length)return;
    userSelected.current=true;
    if(index===currentIndex){
      if(!isPlaying)togglePlay();
      return;
    }
    ++playRequest.current;
    setCurrentIndex(index);
    setPlaybackError(false);
    setIsPlaying(true);
  },[playlist.length,currentIndex,isPlaying,togglePlay]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const { currentTime, duration } = audioRef.current;
      setCurrentTime(currentTime);
      const finiteDuration=Number.isFinite(duration)?duration:0;
      setDuration(finiteDuration);
      setProgress(finiteDuration>0?(currentTime/finiteDuration)*100:0);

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

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newProgress = Math.min(100,Math.max(0,Number(e.target.value)));
    if(!Number.isFinite(newProgress))return;
    setProgress(newProgress);
    if (audioRef.current && Number.isFinite(audioRef.current.duration)&&audioRef.current.duration>0) {
      audioRef.current.currentTime = (newProgress / 100) * audioRef.current.duration;
    }
  },[]);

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


  const compactState = useMemo(() => ({currentSong, isPlaying, currentLyric, isLoading, togglePlay, nextSong, prepareTrack, buffering}),
    [currentSong, isPlaying, currentLyric, isLoading, togglePlay, nextSong, prepareTrack, buffering]);

  return (
    <MusicContext.Provider value={{
        playlist, currentIndex, currentSong, isPlaying, progress, currentTime, duration, currentLyric, isLoading,
        lyrics,lyricIndex,lyricError,retryLyrics,playbackError,listError,retryList:()=>setAttempt(n=>n+1),
        volume, isMuted, playMode, // 暴露新状态
        togglePlay, nextSong, prevSong, handleSeek,
        playSong, prepareTrack, buffering, playerReady:initialized, setVolume, toggleMute, togglePlayMode // 暴露新方法
    }}>
      <CompactMusicContext.Provider value={compactState}>{children}</CompactMusicContext.Provider>
      {currentSong && (
        <audio
          ref={audioRef}
          src={currentSong.src}
          preload={isPlaying||prepared===currentSong.src?'metadata':'none'}
          onError={()=>{if(isPlaying){setIsPlaying(false);setBuffering(false);setPlaybackError(true);}}}
          onWaiting={()=>{if(isPlaying)setBuffering(true)}}
          onPlaying={()=>{setBuffering(false);setPlaybackError(false)}}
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
