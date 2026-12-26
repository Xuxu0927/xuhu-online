import {describe,it,expect} from 'vitest';
import * as dates from '../lib/dates';

describe('Beijing article dates',()=>{
 it('uses Chinese dates and Beijing midnight consistently',()=>{
  expect(dates.formatWritingDate('2026-10-12T16:15:01.442Z')).toBe('2026年10月13日 00:15');
  expect(dates.formatArticleDate('2026-10-12T16:15:01.442Z')).toBe('2026年10月13日');
 });
 it('edits UTC timestamps as Beijing local minutes',()=>{
  expect(dates.toBeijingDateTimeLocal('2026-10-12T16:15:01.442Z')).toBe('2026-10-13T00:15');
  expect(dates.fromBeijingDateTimeLocal('2026-10-13T00:15')).toBe('2026-10-13T00:15:00+08:00');
 });
 it('keeps date-only records on their original calendar day',()=>{
  expect(dates.toBeijingDateTimeLocal('2026-10-13')).toBe('2026-10-13T00:00');
  expect(dates.formatWritingDate('2026-10-13')).toBe('2026年10月13日');
 });
 it('rejects invalid calendar dates instead of normalizing them',()=>{
  for(const value of ['invalid','2026-02-30','2026-02-30T10:00:00Z','2026-13-01','']){
   expect(dates.toBeijingDateTimeLocal(value)).toBe('');
   expect(dates.formatWritingDate(value)).toBe('未设置');
  }
  expect(()=>dates.fromBeijingDateTimeLocal('2026-02-30T10:00')).toThrow('有效');
  expect(()=>dates.fromBeijingDateTimeLocal('')).toThrow('有效');
 });
 it('does not depend on the machine timezone for offset-free legacy times',()=>{
  expect(dates.toBeijingDateTimeLocal('2026-10-13T12:15')).toBe('2026-10-13T12:15');
 });
});
