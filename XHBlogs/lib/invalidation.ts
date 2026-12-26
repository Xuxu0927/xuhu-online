type Invalidate=(path:string,type?:'layout'|'page')=>void;
type Receipt={articleId?:string;results?:{success:boolean;id:string;type:string;seriesId?:string}[]};
export async function invalidateContent(segments:string[],url:string,response:Response,refresh:Invalidate){
 const published:import('./warm-published').PublishedItem[]=[];
 const [route,id]=segments;
 const query=new URL(url).searchParams;
 const post=(slug:string)=>{
  refresh('/');refresh('/posts');refresh('/timeline');refresh('/about');refresh('/posts/'+encodeURIComponent(slug));
 };
 const series=(owner?:string)=>{
  refresh('/series');
  if(owner)refresh('/series/'+encodeURIComponent(owner),'layout');
  else refresh('/series','layout');
 };
 switch(route){
  case 'operations':{
   const receipt:Receipt=await response.clone().json();
   for(const item of receipt.results||[]){
    if(!item.success)continue;
    if(!item.id){refresh('/','layout');break}
    published.push(item);
    if(item.type==='chapter')series(item.seriesId);
    else if(item.type==='about')refresh('/about');
    else post(item.id);
   }
   break;
  }
  case 'articles':if(query.get('type')==='about')refresh('/about');else post(id);break;
  case 'series-membership':{
   const receipt:Receipt=await response.clone().json();
   if(receipt.articleId)post(receipt.articleId);else refresh('/posts','layout');
   series();break;
  }
  case 'chapters':series(query.get('seriesId')||undefined);break;
  case 'moments':refresh('/');refresh('/moments');refresh('/about');break;
  case 'collections':
   if(id==='series'){refresh('/');series()}
   if(id==='albums'){refresh('/');refresh('/photowall')}
   if(id==='friends'||id==='projects')refresh('/'+id);
   break;
  case 'uploads':if(id==='scenery'){refresh('/');refresh('/photowall')}break;
  case 'media':if(id==='actions'){refresh('/');refresh('/photowall')}break;
  case 'config':refresh('/','layout');break;
 }
 return published;
}
