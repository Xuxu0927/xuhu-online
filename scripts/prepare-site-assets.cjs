const sharp=require('../XHBlogs/node_modules/sharp');
const fs=require('node:fs');
const path=require('node:path');
const sources=process.argv.slice(2);
if(sources.length!==5)throw new Error('Provide four wallpaper paths followed by an avatar path.');
const output=path.resolve(__dirname,'../XHBlogs/public/images/site');
fs.mkdirSync(output,{recursive:true});
(async()=>{
 for(let i=0;i<4;i++){
  const name=['lake','mountains','river','evening'][i];
  for(const width of [640,960,1920]){
   const file=path.join(output,name+(width===1920?'':'-'+width)+'.webp');
   await sharp(sources[i]).rotate().resize({width,withoutEnlargement:true}).webp({quality:78,effort:5}).toFile(file);
   console.log(path.basename(file),fs.statSync(file).size);
  }
 }
 await sharp(sources[4]).rotate().resize({width:320,height:320,fit:'cover'}).webp({quality:88}).toFile(path.join(output,'avatar.webp'));
 await sharp(sources[4]).rotate().resize({width:64,height:64,fit:'cover'}).png().toFile(path.join(output,'favicon.png'));
 console.log('Avatar and favicon generated');
})().catch(error=>{console.error(error);process.exitCode=1;});
