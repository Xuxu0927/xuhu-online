import type {Root} from 'hast';
import {visit} from 'unist-util-visit';
import {localImageVariants} from './site-images';
export default function imageDelivery(){return (tree:Root)=>{
 visit(tree,'element',node=>{if(node.tagName!=='img')return;node.properties.loading='lazy';node.properties.decoding='async';
  const src=node.properties.src;if(typeof src!=='string')return;const variants=localImageVariants(src);if(variants){node.properties.srcSet=variants;node.properties.sizes='(max-width: 640px) 90vw, 800px';}
 });
};}
