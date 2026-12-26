import SiteImage from './SiteImage';
import './moment-backdrop.css';
export default function MomentBackdrop({images}:{images?:string[]}){
 return images?.[0]?<div className="moment-backdrop" aria-hidden="true"><SiteImage src={images[0]} alt="" sizes="(max-width: 768px) 100vw, 600px"/><div className="moment-backdrop-shade"/></div>:null;
}
