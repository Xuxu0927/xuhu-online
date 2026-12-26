import Link from 'next/link';
export default function NotFound(){
 return <main className="mx-auto max-w-xl pt-[25vh] text-center"><div className="bg-white/80 dark:bg-slate-900/85 rounded-3xl p-10"><h1 className="text-3xl mb-6">页面不存在</h1><Link prefetch={false} href="/" className="underline">返回首页</Link></div></main>
}
