export const defaultCommentPages={home:false,posts:false,series:false,moments:true,projects:false,music:true,gallery:false,friends:true,about:true,archives:false};
export type CommentPage=keyof typeof defaultCommentPages;
export type CommentPages=Partial<Record<CommentPage,boolean>>;
export const commentPageLabels:Record<CommentPage,string>={home:'首页',posts:'文章列表',series:'专栏',moments:'说说',projects:'项目',music:'音乐',gallery:'照片墙',friends:'友链',about:'关于',archives:'归档'};
export function commentPageForPath(pathname:string):CommentPage|undefined{
 if(pathname==='/')return 'home';
 const segment=pathname.split('/')[1];
 return ({posts:'posts',series:'series',moments:'moments',projects:'projects',music:'music',photowall:'gallery',friends:'friends',about:'about',timeline:'archives',archives:'archives'} as Record<string,CommentPage>)[segment];
}
export function commentsAllowed(pathname:string,global:{enabled:boolean}|undefined,pages:CommentPages={},articleEnabled=true):boolean{
 if(!global?.enabled)return false;
 if(/^\/posts\/[^/]+\/?$/.test(pathname)||/^\/series\/[^/]+\/[^/]+\/?$/.test(pathname))return articleEnabled;
 const page=commentPageForPath(pathname);
 return page!==undefined&&(pages[page]??defaultCommentPages[page]);
}
