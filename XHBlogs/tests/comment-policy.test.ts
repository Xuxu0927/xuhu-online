import {describe,it,expect} from 'vitest';
import matter from '../lib/frontmatter';
import {commentsAllowed,defaultCommentPages} from '../lib/comment-policy';

describe('comment policy',()=>{
 it('preserves existing pages and enables old article comments',()=>{
  expect(matter('old article').data.commentsEnabled).toBe(true);
  expect(defaultCommentPages).toEqual({home:false,posts:false,series:false,moments:true,projects:false,music:true,gallery:false,friends:true,about:true,archives:false});
 });
 it('keeps article detail independent from list and global switch wins',()=>{
  expect(commentsAllowed('/series/study/intro',{enabled:true},{series:false},true)).toBe(true);
  expect(commentsAllowed('/series/study/intro',{enabled:true},{series:true},false)).toBe(false);
  expect(commentsAllowed('/posts/example',{enabled:true},{posts:false},true)).toBe(true);
  expect(commentsAllowed('/posts/example',{enabled:true},{posts:true},false)).toBe(false);
  expect(commentsAllowed('/posts',{enabled:true},{posts:false})).toBe(false);
  expect(commentsAllowed('/posts/example',{enabled:false},{posts:true},true)).toBe(false);
 });
 it('maps album and moment detail to column and excludes private routes',()=>{
  expect(commentsAllowed('/photowall/album',{enabled:true},{gallery:true})).toBe(true);
  expect(commentsAllowed('/moments/example',{enabled:true},{moments:false})).toBe(false);
  expect(commentsAllowed('/timeline',{enabled:true},{archives:true})).toBe(true);
  expect(commentsAllowed('/admin',{enabled:true},{home:true})).toBe(false);
 });
 it('reads explicit boolean false from Markdown imports',()=>{
  expect(matter('---\ncommentsEnabled: false\n---\nbody').data.commentsEnabled).toBe(false);
 });
});

it('series comments follow the integrated switch for both index and detail',()=>{expect(commentsAllowed('/series',{enabled:true},{series:true})).toBe(true);expect(commentsAllowed('/series/study',{enabled:true},{series:false})).toBe(false);expect(commentsAllowed('/series/study',{enabled:true},{})).toBe(false);});
