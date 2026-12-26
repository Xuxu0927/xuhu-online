import type {NextConfig} from "next";
const nextConfig:NextConfig={output:"standalone",cacheHandler:require.resolve("./runtime-cache-handler.cjs"),cacheMaxMemorySize:0,devIndicators:false,images:{unoptimized:true},experimental:{globalNotFound:true,cpus:1,webpackMemoryOptimizations:true},poweredByHeader:false,typescript:{ignoreBuildErrors:process.env.XH_DEFER_TYPECHECK==="1"},async headers(){return [{source:'/images/site/:path*',headers:[{key:'Cache-Control',value:'public, max-age=3600, stale-while-revalidate=86400'}]},{source:'/images/backgrounds/:path*',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]},{source:'/fonts/:path*',headers:[{key:'Cache-Control',value:'public, max-age=86400, stale-while-revalidate=604800'}]},{source:'/fonts/source-han-sans/common-:hash.woff2',headers:[{key:'Cache-Control',value:'public, max-age=31536000, immutable'}]}];}};
export default nextConfig;


