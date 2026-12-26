const legacyImages:Record<string,string>={
 '69c1e38ac1846.jpg':'avatar.webp','69c1e38b4c370.jpg':'lake.webp','69c26fe4acdb5.jpg':'mountains.webp','69c26fe4d9486.jpg':'river.webp','69c1e38b346cb.jpg':'mountains.webp','69c23dc278c78.jpg':'evening.webp','69c24230de927.jpg':'river.webp','69c24230a5ff8.jpg':'mountains.webp','69c24230d661d.jpg':'evening.webp','69cb69bb530d8.jpg':'lake.webp',
};
export function resolveSiteImage(src:string){
 if(src.startsWith('https://bu.dusays.com/')){const replacement=legacyImages[src.split('/').at(-1)||''];if(replacement)return `/images/site/${replacement}`;}
 return src;
}
export function localImageVariants(src:string):string|undefined{
 const origin=src.match(/^https?:\/\/(?:www\.)?xuhu\.online(?=\/uploads\/)/)?.[0];
 if(origin){const variants=localImageVariants(src.slice(origin.length));return variants?.split(', ').map(value=>origin+value).join(', ');}
 const upload=src.match(/^(\/uploads\/(?:(?:articles|about|chapters)\/[\p{L}\p{N}_-]+\/)?[a-f0-9]{32}-r(\d+))\.webp$/u);
 if(upload){const width=Number(upload[2]);return [...[640,960].filter(size=>size<width).map(size=>`${upload[1]}-${size}.webp ${size}w`),`${src} ${width}w`].join(', ');}
 const match=src.match(/^(?:\/images\/site\/(lake|mountains|river|evening)|\/images\/backgrounds\/scenery-\d{3}-[a-f0-9]{8}|\/uploads\/scenery-[a-f0-9]{32})\.webp$/);
 return match?`${src.replace('.webp','-640.webp')} 640w, ${src.replace('.webp','-960.webp')} 960w, ${src} 1920w`:undefined;
}
