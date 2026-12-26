'use client';

import {useEffect, useRef} from 'react';
import {Moon, Sun} from 'lucide-react';
import {useTheme} from '../ThemeProvider';
import {layoutEquations} from './equation-layout';

export default function ReadingControls({hasEquations}: {hasEquations: boolean}) {
  const themeButton = useRef<HTMLButtonElement>(null);
  const {isDark, toggleTheme} = useTheme();

  useEffect(() => {
    if (!hasEquations) return;
    const content = themeButton.current?.closest('article')?.querySelector<HTMLElement>('#article-content');
    if (content) return layoutEquations(content);
  }, [hasEquations]);

  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    const show = () => root.removeAttribute('data-reading-scroll');
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y-last) < 8 && y > 100) return;
      const hide = y > last && y > 100 && y + innerHeight < root.scrollHeight - 20 && !document.getElementById('reading-tools');
      last = y;
      root.toggleAttribute('data-reading-scroll', hide);
    };
    function onKey(e:KeyboardEvent) { if (e.key === 'Tab' || e.key === 'Escape') show() }
    window.addEventListener('scroll', onScroll, {passive:true});
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', show);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', show);
      show();
    };
  }, []);

  return <button ref={themeButton} type="button" className="reading-theme" aria-label={isDark?'文章切换到日间':'文章切换到夜间'} onClick={toggleTheme}>
    {isDark ? <Sun size={17}/> : <Moon size={17}/>}
  </button>;
}
