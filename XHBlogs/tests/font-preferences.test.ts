import {describe,it,expect} from 'vitest';
import {fontOptions,isSiteFont,resolveSiteFont} from '../lib/font-preferences';

describe('website font preferences',()=>{
 it('uses the administrator default until a visitor explicitly chooses a font',()=>{
  expect(resolveSiteFont(undefined,'song')).toBe('song');
  expect(resolveSiteFont('default','kai')).toBe('kai');
  expect(resolveSiteFont('system','kai')).toBe('system');
 });
 it('rejects unknown choices and safely handles legacy configuration',()=>{
  expect(resolveSiteFont('missing-font','song')).toBe('song');
  expect(resolveSiteFont(null,'unknown')).toBe('source-han');
  expect(resolveSiteFont(undefined,undefined)).toBe('source-han');
  for(const value of [null,[],{},true,1,'serif','default'])expect(isSiteFont(value)).toBe(false);
  for(const font of fontOptions)expect(isSiteFont(font.value)).toBe(true);
 });
});
