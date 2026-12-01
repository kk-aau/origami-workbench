import {useEffect,useRef,useState} from 'react';

export interface DiagramFileSaveProgress {stage:string;started:number;written?:number;total?:number;done?:boolean;error?:boolean}
export default function DiagramFileSavingDialog({state,onClose}:{state:DiagramFileSaveProgress;onClose:()=>void}){
  const dialog=useRef<HTMLElement>(null),[now,setNow]=useState(Date.now());
  useEffect(()=>{if(state.done)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[state.done]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  const percent=state.total?Math.min(100,Math.floor((state.written??0)/state.total*100)):undefined;
  return <div className="diagram-modal-backdrop"><section ref={dialog} tabIndex={-1} className="diagram-confirm-modal ui-dialog" role="dialog" aria-modal="true" aria-label="保存折序工程" onKeyDown={event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();if(state.done)onClose();}
    if(event.key==='Tab'){event.preventDefault();(dialog.current?.querySelector('button')??dialog.current)?.focus();}
  }}><h2>{state.done?state.error?'保存未完成':'保存结果':'正在保存工程'}</h2>
    <p role={state.error?'alert':'status'} aria-live="polite">{state.stage}</p>
    <p className="diagram-note">保存为新版压缩 .zds。需要在旧版软件打开时，请在“折序工程”中选择“导出工程备份”，导出兼容 JSON。</p>
    {!state.done&&<><progress aria-label="工程保存进度" max={100} value={percent} style={{width:'100%'}}/>
      <p>{percent===undefined?'处理中':`写入 ${percent}%`} · 已用 {Math.max(0,Math.floor((now-state.started)/1000))} 秒</p></>}
    {state.done&&<div><button type="button" onClick={onClose}>关闭</button></div>}
  </section></div>;
}
