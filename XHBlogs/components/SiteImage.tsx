import type {ImgHTMLAttributes} from 'react';
import {localImageVariants,resolveSiteImage} from '@/lib/site-images';
export default function SiteImage({src='',sizes='(max-width: 640px) 100vw, 800px',loading='lazy',...props}:ImgHTMLAttributes<HTMLImageElement>){
 const resolved=typeof src==='string'?resolveSiteImage(src):src;
 const variants=typeof resolved==='string'?localImageVariants(resolved):undefined;
 return <img {...props} src={resolved} srcSet={variants||props.srcSet} sizes={sizes} loading={loading} decoding="async"/>;
}
