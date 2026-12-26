"use client";
import {createContext,useContext,useEffect,useRef,useState} from 'react';
const ThemeContext=createContext({isDark:true,toggleTheme:()=>{}});
const timeTheme=()=>{const hour=new Date().getHours();return hour<7||hour>=19;};
export function ThemeProvider({children}:{children:React.ReactNode}){
 const [isDark,setIsDark]=useState(true),[mounted,setMounted]=useState(false);
 const period=useRef<boolean|null>(null);
 useEffect(()=>{
  const sync=()=>{const dark=timeTheme();if(period.current!==dark){period.current=dark;setIsDark(dark);document.documentElement.classList.toggle('dark',dark);}};
  sync();setMounted(true);const timer=setInterval(sync,30000);
  window.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync);};
 },[]);
 useEffect(()=>{if(mounted)document.documentElement.classList.toggle('dark',isDark);},[isDark,mounted]);
 const toggleTheme=()=>{
  const root=document.documentElement;
  root.classList.add('switching-theme');
  setIsDark(value=>!value);
  setTimeout(()=>root.classList.remove('switching-theme'),260);
 };

 return <ThemeContext.Provider value={{isDark,toggleTheme}}>{children}</ThemeContext.Provider>;
}
export const useTheme=()=>useContext(ThemeContext);
