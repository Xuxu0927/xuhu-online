import React,{createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it,vi} from 'vitest';
import ProfileCard from '../components/ProfileCard';
import {SeriesDetail} from '../app/series/SeriesClient';

vi.mock('next/navigation',()=>({useRouter:()=>({push:vi.fn()})}));
vi.mock('../components/SiteConfigProvider',()=>({useSiteData:()=>({config:{authorName:'作者',bio:'简介',avatarUrl:'/avatar.png'}})}));
vi.mock('../components/ClientSocials',()=>({default:()=>null}));

it('shows the series count between articles and moments while keeping photos',()=>{
 const html=renderToStaticMarkup(createElement(ProfileCard,{postCount:11,seriesCount:4,momentCount:7,photoCount:23}));
 expect(html).toMatch(/11<\/div>.*文章.*4<\/div>.*专栏.*7<\/div>.*说说.*23<\/div>.*照片/);
});

it('shows chapter titles and links without chapter summaries or dates',()=>{
 const html=renderToStaticMarkup(createElement(SeriesDetail,{series:{id:'study',title:'学习专栏',description:'保留专栏简介',cover:'',articleIds:['first'],posts:[{slug:'first',title:'绪论',description:'通信原理笔记',date:'2026-10-24',cover:'',tags:[]}]}}));
 expect(html).toContain('绪论');
 expect(html).toContain('/posts/first?series=study');
 expect(html).toContain('保留专栏简介');
 expect(html).not.toContain('通信原理笔记');
 expect(html).not.toContain('<time');
});
