import katex from 'katex';
import {Monitor,Smartphone} from 'lucide-react';
import defaults from '@/data/default-site.json';
import {isReadingSize,maxReadingSize,minReadingSize,readingDevices,type ReadingSizeKey} from '@/lib/reading-sizes';

const options = Array.from({length:maxReadingSize-minReadingSize+1}, (_,i)=>minReadingSize+i);
const samplePeriod = katex.renderToString('T_s');
const sampleRate = katex.renderToString('f_s = \\frac{1}{T_s}',{displayMode:true});

type Props = {
  data: Record<string,unknown>;
  onChange: (key:ReadingSizeKey,value:number)=>void;
};

export default function ReadingSizeSettings({data,onChange}:Props){
  const size = (key:ReadingSizeKey) => isReadingSize(data[key]) ? data[key] : defaults[key];
  return <details className="config-group" name="site-setting-groups">
    <summary>阅读字号</summary>
    <div className="config-fields">
      {readingDevices.map(({body,equation,label})=>{
        const Icon = body==='desktopBodyPx' ? Monitor : Smartphone;
        return <fieldset key={body} className="min-w-0">
          <legend className="mb-3 flex items-center gap-2 font-semibold"><Icon size={17} aria-hidden/>{label}</legend>
          <div className="grid grid-cols-2 gap-3">
            {([body,equation] as const).map(key=>{
              const name = key===body ? '正文字号' : '公式字号';
              return <label key={key} className="config-field">{name}
                <select className="admin-input mt-1" aria-label={label+'默认'+name} value={size(key)}
                  onChange={event=>onChange(key,Number(event.target.value))}>
                  {options.map(px=><option key={px} value={px}>{px} px</option>)}
                </select>
              </label>;
            })}
          </div>
          <div className="reading-size-preview" aria-label={label+'字号预览'} style={{fontSize:size(body)}}>
            <p>设采样周期为<span dangerouslySetInnerHTML={{__html:samplePeriod}}/>。</p>
            <div style={{fontSize:size(equation)}} dangerouslySetInnerHTML={{__html:sampleRate}}/>
          </div>
        </fieldset>;
      })}
    </div>
    <p className="config-hint mt-3">行内公式跟随正文，独立公式使用公式字号。</p>
  </details>;
}
