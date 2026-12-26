"use client";
import Link from 'next/link';
import {Music2,ArrowUpRight,SkipBack,SkipForward,Play,Pause} from 'lucide-react';
import {useMusic} from './MusicProvider';
import './cloud-player.css';
const formatTime=(time:number)=>{if(!Number.isFinite(time)||time<0)return '00:00';return `${Math.floor(time/60).toString().padStart(2,'0')}:${Math.floor(time%60).toString().padStart(2,'0')}`;};
export default function CloudPlayer(){
 const {playlist,currentSong,isPlaying,progress,currentTime,duration,isLoading,playerReady,prepareTrack,buffering,togglePlay,nextSong,prevSong,handleSeek,listError,retryList,playbackError}=useMusic();
 return <section aria-label="首页音乐播放器" className="home-player music-typography rounded-3xl bg-white/40 dark:bg-slate-800/50 backdrop-blur-md border border-white/40 dark:border-white/10 shadow-xl">
  <header className="home-player-heading"><span><Music2 size={14}/>Cloud Music</span><Link href="/music" aria-label="打开音乐页面">音乐<ArrowUpRight size={14}/></Link></header>
  {isLoading?<div className="home-player-empty" role="status">正在加载音乐…</div>:listError?<div className="home-player-empty" role="status">歌单加载失败，<button onClick={retryList} className="underline">重试</button></div>:!currentSong||!playlist.length?<div className="home-player-empty">暂无音乐</div>:<>
   <Link href="/music" key={currentSong.id} className="home-player-track track-change"><img src={currentSong.cover} alt={`${currentSong.title}封面`} referrerPolicy="no-referrer"/><div><h3>{currentSong.title}</h3><p role="status">{playbackError?'播放失败，点击播放重试':currentSong.artist}</p></div></Link>
   <div className="home-player-progress"><input aria-label="播放进度" type="range" min="0" max="100" value={progress} onChange={handleSeek} style={{background:`linear-gradient(to right,#818cf8 ${progress}%,rgb(148 163 184 / .25) ${progress}%)`}}/><div><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div></div>
   <div className="home-player-controls"><button disabled={!playerReady} type="button" aria-label="上一首" onClick={prevSong}><SkipBack size={20}/></button><button disabled={!playerReady} type="button" className="home-player-play player-action" aria-busy={buffering} onPointerEnter={prepareTrack} onPointerDown={prepareTrack} onFocus={prepareTrack} aria-label={isPlaying?'暂停':'播放'} onClick={togglePlay}>{isPlaying?<Pause size={21}/>:<Play size={21}/>}</button><button disabled={!playerReady} type="button" aria-label="下一首" onClick={nextSong}><SkipForward size={20}/></button></div>
  </>}
 </section>;
}
