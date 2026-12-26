import {it,expect} from 'vitest';
import {canPrepareTrack,playbackSource} from '../lib/track-start';

const id='a'.repeat(32);
const mp3='/uploads/'+id+'.mp3';
const stream='/uploads/playback/'+id+'.mp3';
it('uses a playback stream only for original local MP3 addresses',()=>{
 expect(playbackSource(mp3)).toBe(stream);
 for(const url of [stream,'https://media.example.org'+mp3,mp3+'?v=1',mp3+'.ogg','/uploads/'+id+'.flac','/uploads/demo.mp3']){
  expect(playbackSource(url)).toBe(url);
 }
});
it('skips speculative traffic on limited networks and third party hosts',()=>{
 const browser={onLine:true,connection:{effectiveType:'4g'}} as unknown as Navigator;
 expect(canPrepareTrack(stream,browser)).toBe(true);
 expect(canPrepareTrack('https://media.example.org'+mp3,browser)).toBe(false);
 expect(canPrepareTrack(stream,{onLine:false} as Navigator)).toBe(false);
 for(const connection of [{saveData:true},{effectiveType:'2g'},{effectiveType:'3g'}]){
  expect(canPrepareTrack(stream,{connection} as unknown as Navigator)).toBe(false);
 }
});
