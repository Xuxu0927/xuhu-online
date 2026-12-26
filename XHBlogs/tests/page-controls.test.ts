import React, {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import MusicClient from '../app/music/MusicClient';
import TimelineClient from '../components/TimelineClient';
import PhotoWallClient from '../app/photowall/PhotoWallClient';
import ClientSocials from '../components/ClientSocials';

const {config}=vi.hoisted(()=>({config:{musicTitle:'音乐',archivesTitle:'归档',galleryTitle:'画廊',giscusConfig:{enabled:true},commentPages:{music:true},social:{qq:'1124533793',wechat:'XingHuisama'}}}));
// Keep page rendering real; replace app-wide providers and browser-only shells.
vi.mock('../components/SiteConfigProvider',()=>({useSiteConfig:()=>config,useSiteData:()=>({config,albums:[]})}));
vi.mock('../components/Navbar',()=>({default:()=>null}));
vi.mock('../components/PageTransition',()=>({default:({children}:{children:React.ReactNode})=>children}));
vi.mock('../components/ToastProvider',()=>({useToast:()=>({showToast:()=>{}})}));
vi.mock('../components/Comments',()=>({default:()=>null}));
vi.mock('../components/music/MusicProvider',()=>({useMusic:()=>({playlist:[],currentSong:{title:'测试歌曲'},progress:0,currentTime:0,duration:0,volume:1,isLoading:false,handleSeek:()=>{}})}));

beforeEach(()=>{config.giscusConfig.enabled=true;config.commentPages.music=true;});
describe('public page controls',()=>{
 it.each(['global','music'])('removes the entire music message board when %s comments are disabled',switchName=>{
  if(switchName==='global')config.giscusConfig.enabled=false;else config.commentPages.music=false;
  const html=renderToStaticMarkup(createElement(MusicClient));
  expect(html).not.toContain('乐迷留言板');
  expect(html).not.toContain('听着这首歌');
 });
 it('retains the music message board when comments are enabled',()=>{
  expect(renderToStaticMarkup(createElement(MusicClient))).toContain('乐迷留言板');
 });
 it('shows archives without category tabs or a search magnifier',()=>{
  const html=renderToStaticMarkup(createElement(TimelineClient,{posts:[]}));
  expect(html).not.toContain('全部档案');
  expect(html).not.toContain('通信原理');
  expect(html).not.toContain('lucide-search');
 });
 it('shows the album index without photo view controls or a search magnifier',()=>{
  const html=renderToStaticMarkup(createElement(PhotoWallClient,{albums:[]}));
  expect(html).not.toContain('照片浏览方式');
  expect(html).not.toContain('<svg');
 });
 it('offers QQ as a contact button rather than an external link',()=>{
  const html=renderToStaticMarkup(createElement(ClientSocials));
  expect(html).toContain('aria-label="查看 qq"');
  expect(html).not.toContain('wpa.qq.com');
 });
});
