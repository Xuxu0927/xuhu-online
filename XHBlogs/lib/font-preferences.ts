export const fontOptions=[
 {value:'source-han',label:'思源黑体 · 清晰',preview:'"XH Reading Sans", sans-serif'},
 {value:'system',label:'系统黑体 · 简洁',preview:'"PingFang SC", "Microsoft YaHei", sans-serif'},
 {value:'song',label:'宋体 · 书卷',preview:'"Songti SC", SimSun, serif'},
 {value:'kai',label:'楷体 · 雅致',preview:'KaiTi, STKaiti, serif'},
] as const;
export type SiteFont=typeof fontOptions[number]['value'];
export function isSiteFont(value:unknown):value is SiteFont{return fontOptions.some(font=>font.value===value);}
export function resolveSiteFont(preference:unknown,siteDefault:unknown):SiteFont{
 return isSiteFont(preference)?preference:isSiteFont(siteDefault)?siteDefault:'source-han';
}
