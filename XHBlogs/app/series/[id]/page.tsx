import {notFound} from 'next/navigation';
import Navbar from '@/components/Navbar';
import PageTransition from '@/components/PageTransition';
import {readSeries} from '@/lib/series';
import {readPublicConfig} from '@/lib/content';
import {SeriesDetail} from '../SeriesClient';
type Props={params:Promise<{id:string}>};
export const revalidate=60;
export async function generateMetadata({params}:Props){const {id}=await params;const item=readSeries().find(series=>series.id===id);if(!item)notFound();return {title:`${item.title} | ${readPublicConfig().title}`,description:item.description};}
export default async function SeriesPage({params}:Props){const {id}=await params;const item=readSeries().find(series=>series.id===id);if(!item)notFound();return <div className="min-h-screen pb-24"><Navbar/><PageTransition><main className="page-shell"><SeriesDetail series={item}/></main></PageTransition></div>;}

export function generateStaticParams(){return [];}
