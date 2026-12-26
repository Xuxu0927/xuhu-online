import {describe,it,expect} from 'vitest';
import {socialHref} from '../lib/social-links';
describe('contact destinations',()=>{
 it('opens QQ/Gmail email in a mail client',()=>{expect(socialHref('email','1124533793@qq.com')).toBe('mailto:1124533793@qq.com');expect(socialHref('google','mailto:owner@gmail.com')).toBe('mailto:owner@gmail.com');});
 it('normalizes website links',()=>{expect(socialHref('gitee','gitee.com/owner')).toBe('https://gitee.com/owner');expect(socialHref('wechat','https://example.com/contact')).toBe('https://example.com/contact');});
 it('keeps QQ contacts available for display and copying',()=>{expect(socialHref('qq','1124533793')).toBeNull();expect(socialHref('qq','https://wpa.qq.com/msgrd?uin=1124533793')).toBeNull();});
 it('keeps plain WeChat IDs available for copying without inventing a link',()=>{expect(socialHref('wechat','XingHuisama')).toBeNull();});
 it('rejects executable or credentialed URLs',()=>{expect(socialHref('github','javascript:alert(1)')).toBeNull();expect(socialHref('github','https://owner:password@example.com')).toBeNull();});
});
