'use client';
import {createContext,useContext,useState,useRef,useEffect,useCallback,type ReactNode} from 'react';
import {motion,AnimatePresence,useReducedMotion} from 'framer-motion';
import {CheckCircle2,AlertCircle,Info,X,LoaderCircle} from 'lucide-react';
type NoticeType='success'|'warning'|'error'|'info';
type Notice={id:number;text:string;type:NoticeType};
const ToastContext=createContext<{showToast:(text:string,type?:NoticeType)=>void}|null>(null);
export function ToastProvider({children}:{children:ReactNode}){
 const [notice,setNotice]=useState<Notice|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),sequence=useRef(0);
 const reduced=useReducedMotion();
 const dismiss=useCallback(()=>{if(timer.current)clearTimeout(timer.current);setNotice(null);},[]);
 const showToast=useCallback((text:string,type:NoticeType='success')=>{
  if(!text)return;if(timer.current)clearTimeout(timer.current);
  const id=++sequence.current;setNotice({id,text,type});
  timer.current=setTimeout(()=>setNotice(current=>current?.id===id?null:current),type==='error'?6500:4000);
 },[]);
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
 const Icon=notice?.type==='success'?CheckCircle2:notice?.type==='info'?Info:AlertCircle;
 return <ToastContext.Provider value={{showToast}}>{children}<div className="fixed inset-x-0 top-4 md:top-6 z-[10050] flex justify-center px-4 pointer-events-none"><AnimatePresence mode="wait">{notice&&<motion.div key={notice.id} role={notice.type==='error'?'alert':'status'} aria-live={notice.type==='error'?'assertive':'polite'} initial={{opacity:0,y:reduced?0:-64,scale:reduced?1:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:reduced?0:-32}} transition={{type:'spring',stiffness:380,damping:30}} className="relative pointer-events-auto flex items-center gap-3 w-fit max-w-xl overflow-hidden rounded-2xl border border-white/70 dark:border-white/15 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl shadow-[0_16px_48px_-12px_rgba(15,23,42,.35)] px-5 py-4 text-slate-900 dark:text-slate-100">
 <span className={`shrink-0 ${notice.type==='success'?'text-emerald-600 dark:text-emerald-400':notice.type==='error'?'text-rose-600 dark:text-rose-400':notice.type==='warning'?'text-amber-600 dark:text-amber-400':'text-indigo-600 dark:text-indigo-400'}`}>{notice.text.includes('正在')?<LoaderCircle size={22} className="animate-spin motion-reduce:animate-none"/>:<Icon size={22}/>}</span><span className="text-sm md:text-base font-semibold leading-6">{notice.text}</span><button aria-label="关闭提示" className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-slate-500/10" onClick={dismiss}><X size={17}/></button>
 <motion.div className="absolute bottom-0 left-0 h-0.5 bg-indigo-500/50 w-full origin-left" initial={{scaleX:1}} animate={{scaleX:0}} transition={{duration:notice.type==='error'?6.5:4,ease:'linear'}}/>
 </motion.div>}</AnimatePresence></div></ToastContext.Provider>;
}
export function useToast(){const value=useContext(ToastContext);if(!value)throw new Error('ToastProvider is required');return value;}
export function useFeedback(){const {showToast}=useToast();return useCallback((text:string,type?:NoticeType)=>{
 if(text)showToast(text,type||(/失败|错误|不能|需要|无效|超过|格式有误|error|invalid|failed|untrusted|unavailable/i.test(text)?'error':/正在|处理中/.test(text)?'info':'success'));
},[showToast]);}
