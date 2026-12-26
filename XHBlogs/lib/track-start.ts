// Only rewrite local immutable MP3 uploads. Signed/external URLs and the
// URLs used by the editor or for downloads keep their original meaning.
export function playbackSource(url:string){
  return url.replace(/^\/uploads\/([a-f0-9]{32}\.mp3)$/, '/uploads/playback/$1');
}

export function canPrepareTrack(source:string, browser:Navigator){
  if(!/^\/uploads\/(?:playback\/)?[a-f0-9]{32}\.(?:mp3|ogg|flac|m4a|wav)$/.test(source))return false;
  const connection=(browser as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  return browser.onLine!==false && !connection?.saveData &&
    !['slow-2g','2g','3g'].includes(connection?.effectiveType||'');
}
