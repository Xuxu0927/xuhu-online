
import "./globals.css";
import {ThemeProvider} from "../components/ThemeProvider";
import {ToastProvider} from "../components/ToastProvider";
import {SiteConfigProvider} from "../components/SiteConfigProvider";
import {FontPreference} from "../components/FontPreference";
import SiteScene from "../components/SiteScene";
import {siteData,readPublicConfig} from "../lib/content";
export const revalidate=60;
export function generateMetadata(){const config=readPublicConfig();return {title:config.title,description:config.bio,icons:{icon:config.faviconUrl},alternates:{types:{'application/rss+xml':'/feed.xml'}}};}
export default function RootLayout({children}:{children:React.ReactNode}){
 const data=siteData();
 return <html lang="zh-CN" data-site-font={data.config.defaultFont} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"(function(){var h=new Date().getHours();document.documentElement.classList.toggle('dark',h<7||h>=19)})()"}}/></head><body className="min-h-screen text-slate-900 dark:text-slate-100"><SiteConfigProvider data={data}><FontPreference><ThemeProvider><ToastProvider><SiteScene>{children}</SiteScene></ToastProvider></ThemeProvider></FontPreference></SiteConfigProvider></body></html>;
}
