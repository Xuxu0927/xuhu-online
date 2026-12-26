import Navbar from '@/components/Navbar';
import PageTransition from '@/components/PageTransition';
import {readSeries} from '@/lib/series';
import {readPublicConfig} from '@/lib/content';
import {SeriesIndex} from './SeriesClient';
export const revalidate=60;
export function generateMetadata(){return {title:`专栏 | ${readPublicConfig().title}`};}
export default function SeriesPage(){return <div className="min-h-screen pb-24"><Navbar/><PageTransition><main className="page-shell"><SeriesIndex title={readPublicConfig().seriesTitle} series={readSeries()}/></main></PageTransition></div>;}
