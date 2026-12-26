import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
const read=(path:string)=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
it('date labels use clean sans and tabular figures without their own badge background',()=>{
 const css=read('app/date-time.css');
 expect(css).toContain('"Segoe UI"');expect(css).toContain('font-variant-numeric: tabular-nums');expect(css).toContain('background: transparent');
 for(const file of ['components/AboutClient.tsx','components/LatestPostsCarousel.tsx','components/SearchBar.tsx','components/reading/ArticlePage.tsx','components/TimelineClient.tsx','components/TimelineNode.tsx','app/posts/PostsClient.tsx','app/photowall/PhotoWallClient.tsx','app/moments/MomentList.tsx']){
  const source=read(file),labels=[...source.matchAll(/className="(date-time(?:\s[^"]*)?)"/g)];
  expect(labels.length,file).toBeGreaterThan(0);
  for(const label of labels)expect(label[1],file).not.toMatch(/(?:^|\s)(?:dark:)?(?:bg-|font-mono|backdrop-blur)/);
 }
 expect(read('components/reading/ArticlePage.tsx')).toContain('className="reading-paper ');
 expect(read('components/reading/reader.css')).toContain('background:var(--read-paper)');
});
