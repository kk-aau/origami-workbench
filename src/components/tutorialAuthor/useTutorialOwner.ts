import {useEffect,useRef} from 'react';

export function useTutorialOwner(){
 const release=useRef<(()=>void)|undefined>(undefined),alive=useRef(true);
 const relinquish=()=>{release.current?.();release.current=undefined;};
 useEffect(()=>{alive.current=true;window.addEventListener('pagehide',relinquish);return ()=>{alive.current=false;window.removeEventListener('pagehide',relinquish);relinquish();};},[]);
 async function acquire(){
   if(!navigator.locks)throw Error('当前环境不能确认教学窗口的所有权');
   await new Promise<void>((ok,no)=>{void navigator.locks.request('zhezhi-interactive-tutorial-owner',{ifAvailable:true},async lock=>{
     if(!lock||!alive.current){no(Error('其他窗口正在教学，请结束原会话后重试'));return;}
     await new Promise<void>(done=>{release.current=done;ok();});
   }).catch(no);});
 }
 return {acquire,relinquish,alive};
}
