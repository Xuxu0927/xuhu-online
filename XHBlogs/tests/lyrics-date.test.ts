import {describe,it,expect} from 'vitest';
import {parseLyrics,activeLyricIndex} from '../lib/lyrics';
import {formatWritingDate} from '../lib/dates';
describe('music lyrics',()=>{
 it('removes an English lyric ending period for timed and plain lyrics',()=>{
  expect(parseLyrics('[00:01.00]Stay with me.')[0].text).toBe('Stay with me');
  expect(parseLyrics('Stay with me.')[0].text).toBe('Stay with me');
  for(const text of ['Wait...','Value 3.14','Why?','中文。'])expect(parseLyrics(text)[0].text).toBe(text);
 });
 it('sorts repeated timestamps and applies LRC offsets',()=>{
  const lines=parseLyrics('[offset:500]\n[00:02.5][00:01.25]第二句\n[00:00.00]第一句');
  expect(lines).toEqual([{time:0.5,text:'第一句'},{time:1.75,text:'第二句'},{time:3,text:'第二句'}]);
  expect(activeLyricIndex(lines,0)).toBe(-1);
  expect(activeLyricIndex(lines,2)).toBe(1);
 });
 it('keeps plain lyrics visible without inventing timing',()=>{
  const lines=parseLyrics('第一句\n第二句');expect(lines.map(line=>line.time)).toEqual([-1,-1]);expect(activeLyricIndex(lines,5)).toBe(-1);
 });
 it('ignores metadata and invalid seconds',()=>expect(parseLyrics('[ar:artist]\n[00:90]invalid\n[00:02.00]valid')).toEqual([{time:2,text:'valid'}]));
 it('preserves bracketed words in plain lyrics',()=>expect(parseLyrics('[Chorus]\nI [still] love you')).toEqual([{time:-1,text:'[Chorus]'},{time:-1,text:'I [still] love you'}]));
});
describe('writing dates',()=>{
 it('formats UTC as Beijing time',()=>expect(formatWritingDate('2026-10-13T04:15:01.442Z')).toBe('2026年10月13日 12:15'));
 it('preserves a date only and safely handles invalid input',()=>{expect(formatWritingDate('2026-10-13')).toBe('2026年10月13日');expect(formatWritingDate('invalid')).toBe('未设置');});
});
