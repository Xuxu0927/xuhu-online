export type MomentPayload={id:string;date:string;content:string;location:string;images:string[]};
export function momentPayload(moment:MomentPayload):MomentPayload{
 const {id,date,content,location,images}=moment;
 return {id,date,content,location:location||'',images:images||[]};
}
