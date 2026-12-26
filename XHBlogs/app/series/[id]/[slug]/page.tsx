import ArticlePage from '@/components/reading/ArticlePage';
import {articleMetadata} from '@/lib/article-metadata';
export const revalidate=60;
type Props={params:Promise<{id:string;slug:string}>};
export default async function Chapter({params}:Props){const {id,slug}=await params;return <ArticlePage slug={slug} seriesId={id}/>;}
export async function generateMetadata({params}:Props){const {id,slug}=await params;return articleMetadata(slug,id);}

export function generateStaticParams(){return [];}
