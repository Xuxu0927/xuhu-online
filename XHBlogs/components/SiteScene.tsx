'use client';
import {usePathname} from 'next/navigation';
import type {CSSProperties,ReactNode} from 'react';
import {useSiteConfig} from './SiteConfigProvider';
import BackgroundEffects from './background/BackgroundEffects';
import BackgroundSlider from './background/BackgroundSlider';
import {MusicProvider} from './music/MusicProvider';
import FloatingPlayer from './music/FloatingPlayer';
import ClickEffect from './background/ClickEffect';
import GlobalToolbox from './GlobalToolbox';
import SearchBar from './SearchBar';
import SplashScreen from './SplashScreen';
import MobileBackButton from './MobileBackButton';
import PageComments from './PageComments';
export default function SiteScene({children}:{children:ReactNode}){
 const pathname=usePathname(),config=useSiteConfig();
 const background=<div className="fixed inset-0 z-[-1] overflow-hidden pointer-events-none" style={{background:`linear-gradient(135deg, ${config.themeColors.join(',')})`}}>
  {!config.useGradient&&<BackgroundSlider/>}
  <div className="absolute inset-0 bg-white/40 dark:bg-slate-950/50"/>
  {!pathname.startsWith('/admin')&&config.enableEffects&&<BackgroundEffects/>}
 </div>;
 if(pathname.startsWith('/admin'))return <main className="min-h-screen relative isolate">{background}{children}</main>;
 return <MusicProvider>
  {pathname==='/'&&<SplashScreen/>}
  <div id="app-mount-root" className="min-h-screen relative" style={{
   '--desktop-body-size':config.desktopBodyPx+'px',
   '--desktop-equation-size':config.desktopEquationPx+'px',
   '--mobile-body-size':config.mobileBodyPx+'px',
   '--mobile-equation-size':config.mobileEquationPx+'px',
  } as CSSProperties}>
   {background}
   {children}
   {pathname!=='/'&&<SearchBar shortcutOnly/>}<PageComments/>
   <FloatingPlayer/><GlobalToolbox/><MobileBackButton/>
   {config.enableEffects&&<ClickEffect/>}
  </div>
 </MusicProvider>;
}
