import {useEffect,useState,type ReactNode} from 'react';

/** Wall time is informational only. Planning has no automatic time limit. */
export default function AnimationPreparation({message,stop,inline=false,children}:{
  message:string;stop:()=>void;inline?:boolean;children?:ReactNode;
}){
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const started=performance.now();
    const timer=window.setInterval(()=>setSeconds(Math.floor((performance.now()-started)/1000)),1000);
    return()=>window.clearInterval(timer);
  },[]);
  return <div className={'diagram-animation-loading'+(inline?' is-inline':'')}>
    <span aria-hidden="true"/>
    <p role="status">{message}</p>
    {seconds>0&&<small>已等待 {seconds} 秒</small>}
    <div className="diagram-preparation-actions">
      <button type="button" onClick={stop}>停止计算</button>
      {children}
    </div>
  </div>;
}
