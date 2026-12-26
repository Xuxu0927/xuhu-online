"use client";
import PageHeader from '@/components/PageHeader';
import PublicMasonry,{MasonryItem} from '@/components/PublicMasonry';
import SiteImage from '../../components/SiteImage';
import {useSiteData} from "@/components/SiteConfigProvider";
import GalleryPhotoView,{GalleryViewControls} from './GalleryPhotoView';
import {galleryHref,galleryRoot} from './gallery-location';
import {useGalleryLocation} from './useGalleryLocation';
import {CopyGalleryLink} from './GalleryPhotoView';

import { useState, useMemo, useEffect } from 'react';
import Navbar from '../../components/Navbar';
import PageTransition from '../../components/PageTransition';
import {  Album } from '../../data/albums';

export default function PhotoWallClient({albums}:{albums:Album[]}) {
  const {config}=useSiteData();
  const {state,openAlbum,closeAlbum,changeMode,select}=useGalleryLocation(albums);
  const {album:currentAlbum,mode:viewMode}=state;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeQuery, setActiveQuery] = useState('');


  useEffect(() => {
    if(!searchQuery){setActiveQuery('');return;}

    const timer = setTimeout(() => {
      setActiveQuery(searchQuery.toLowerCase());

    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { matchedAlbums, matchedPhotos } = useMemo(() => {
    if (!activeQuery) return { matchedAlbums: albums, matchedPhotos: [] };

    const matchedAlbums = albums.filter(album =>
      album.title.toLowerCase().includes(activeQuery) ||
      album.description.toLowerCase().includes(activeQuery)
    );

    const matchedPhotos = albums.flatMap(album =>
      album.photos.map((p,index) => ({ ...p, albumName: album.title, album, index }))
    ).filter(photo => photo.caption?.toLowerCase().includes(activeQuery));

    return { matchedAlbums, matchedPhotos };
  }, [activeQuery, albums]);

  return (
    <div className="min-h-screen relative pb-32">
      <Navbar />

      <PageTransition>
        <div className="page-shell">

          {!currentAlbum && (
            <div>
              <PageHeader title={config.galleryTitle||'光影画廊'} search={                <div className="relative w-full md:w-80 group">
                  <input
                    type="text"
                    placeholder="搜索相册名或照片描述..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-12 px-4 bg-white/40 dark:bg-slate-800/40 backdrop-blur-md border border-white/50 dark:border-white/10 rounded-full text-sm text-slate-800 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 shadow-sm transition-all duration-700"
                  />
                </div>}/>
              <div>

                {activeQuery && matchedPhotos.length > 0 && (
                  <div className="mb-16">
                    <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-6 flex items-center gap-2">
                      <span className="w-2 h-6 bg-indigo-500 rounded-full"></span>
                      匹配的单张照片 ({matchedPhotos.length})
                    </h3>
                    <GalleryPhotoView key={`search-${activeQuery}`} photos={matchedPhotos} mode="grid"/>
                  </div>
                )}

                {activeQuery && matchedAlbums.length > 0 && (
                  <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-6 flex items-center gap-2">
                    <span className="w-2 h-6 bg-purple-500 rounded-full"></span>
                    相关相册 ({matchedAlbums.length})
                  </h3>
                )}

                <PublicMasonry className="mt-10">
                  {matchedAlbums.map(album => (
                    <MasonryItem key={album.id}>
                    <a
                      href={galleryHref({...galleryRoot(viewMode),album})}
                      onClick={event=>{
                        if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
                        event.preventDefault();openAlbum(album);
                      }}
                      className="public-card group cursor-pointer flex flex-col items-center py-5 mb-8"
                    >
                      <div className="relative w-[85%] aspect-[4/3] mb-8">
                        <div className="absolute inset-0 bg-slate-300 dark:bg-slate-700 rounded-[4px] shadow-md transform rotate-6 translate-x-4 translate-y-2 motion-safe:group-hover:rotate-12 motion-safe:group-hover:translate-x-8 motion-safe:transition-transform motion-safe:duration-300 border-[6px] border-white dark:border-slate-200 overflow-hidden opacity-60">
                           {album.photos[2] && <SiteImage src={album.photos[2].url} className="w-full h-full object-cover grayscale blur-[2px]" alt="" />}
                        </div>
                        <div className="absolute inset-0 bg-slate-200 dark:bg-slate-600 rounded-[4px] shadow-lg transform -rotate-3 -translate-x-2 -translate-y-1 motion-safe:group-hover:-rotate-6 motion-safe:group-hover:-translate-x-6 motion-safe:transition-transform motion-safe:duration-300 border-[6px] border-white dark:border-slate-200 overflow-hidden opacity-80 z-10">
                           {album.photos[1] && <SiteImage src={album.photos[1].url} className="w-full h-full object-cover grayscale-[50%]" alt="" />}
                        </div>
                        <div className="absolute inset-0 bg-white dark:bg-slate-200 rounded-[4px] shadow-2xl border-[6px] border-white dark:border-slate-200 overflow-hidden z-20 transform motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-[1.02] transition-all duration-500 relative">
                          <SiteImage src={album.cover} alt={album.title} className="w-full h-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.025]" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex flex-col justify-end p-5">
                            <span className="text-white font-bold text-lg drop-shadow-md motion-safe:translate-y-1 motion-safe:group-hover:translate-y-0 motion-safe:transition-transform motion-safe:duration-200">{album.photos.length} 张照片</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-center px-4 w-full">
                        <div className="flex flex-wrap items-center justify-center gap-2 mb-1">
                          <h2 className="text-xl font-bold text-slate-900 dark:text-white transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400">{album.title}</h2>
                          <span className="date-time surface-meta">{album.date}</span>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-words">{album.description}</p>
                      </div>
                    </a>
                    </MasonryItem>
                  ))}
                </PublicMasonry>

                {activeQuery && matchedAlbums.length === 0 && matchedPhotos.length === 0 && (
                  <div className="text-center py-20 text-slate-500 font-medium">
                    没有匹配的相册或照片
                  </div>
                )}
              </div>
            </div>
          )}

          {currentAlbum && (
            <div>
              <div className="album-heading flex flex-col md:flex-row justify-between items-start md:items-end mb-12 gap-4 border-b border-slate-300/50 dark:border-slate-700/50 pb-6">
                <div>
                  <div className="flex items-center gap-4 mb-4">
                    <button
                      onClick={closeAlbum}
                      className="group flex items-center gap-1.5 text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <span className="bg-white/40 dark:bg-slate-800/50 backdrop-blur-md p-1.5 rounded-lg border border-white/50 dark:border-white/10 shadow-sm group-hover:shadow-md transition-all">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                      </span>
                      返回画廊
                    </button>
                    <CopyGalleryLink href={galleryHref({...galleryRoot(viewMode),album:currentAlbum})} label="复制相册链接"/>
                    <span className="date-time surface-meta">{currentAlbum.date}</span>
                  </div>
                  <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white tracking-wider mb-2">{currentAlbum.title}</h1>
                  <p className="text-slate-600 dark:text-slate-400 font-medium text-lg">{currentAlbum.description}</p>
                </div>

                <div className="surface-meta whitespace-nowrap">
                  {currentAlbum.photos.length} 张照片
                </div>
              </div>

              <GalleryViewControls mode={viewMode} onChange={changeMode}/>
              <GalleryPhotoView key={currentAlbum.id} photos={currentAlbum.photos} mode={viewMode} state={state} onSelect={select}/>
            </div>
          )}

        </div>
      </PageTransition>

    </div>
  );
}

