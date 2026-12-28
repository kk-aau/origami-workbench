import {useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react';

export type SliderSpec={
  min:number;max:number;step:number;
  preview:(value?:number)=>void;
  skipZero?:boolean;
};

const keys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End']);

export function PatternSlider({label,value,spec,disabled,onValue,children}:{
  label:string;value:number;spec:SliderSpec;disabled:boolean;onValue:(value:number)=>void;
  children:(shown:number)=>ReactNode;
}){
  const [draft,setDraft]=useState<number>();
  const gesture=useRef<{id:number|string;next?:number}|undefined>(undefined);
  const {min,max,step,skipZero,preview}=spec;
  function finish(save=false){
    const current=gesture.current;
    if(!current)return;
    gesture.current=undefined;
    setDraft(undefined);
    preview(undefined);
    if(save&&current.next!==undefined&&current.next!==value)onValue(current.next);
  }
  useLayoutEffect(()=>{
    const cancel=()=>finish();
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('blur',cancel);
      cancel();
    };
  },[value,disabled,min,max,step]);
  const shown=draft??value;
  const level=Math.max(0,Math.min(100,100*(shown-min)/(max-min)));
  return <>
    <input type="range" aria-label={'调节'+label} disabled={disabled}
      style={{'--level':level+'%'} as CSSProperties}
      title={disabled?'请先解除公式关联或修正参数':undefined}
      min={min} max={max} step={step} value={shown}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary||gesture.current){e.preventDefault();return;}
        gesture.current={id:e.pointerId};
        e.currentTarget.focus({preventScroll:true});
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={e=>{if(gesture.current?.id===e.pointerId)finish(true);}}
      onLostPointerCapture={e=>{if(gesture.current?.id===e.pointerId)finish();}}
      onPointerCancel={()=>finish()} onBlur={()=>finish()}
      onKeyDown={e=>{
        if(e.key==='Escape'){e.stopPropagation();finish();}
        else if(keys.has(e.key)){
          e.stopPropagation();
          if(!gesture.current)gesture.current={id:e.key};
          else if(gesture.current.id!==e.key)e.preventDefault();
        }
      }}
      onKeyUp={e=>{if(gesture.current?.id===e.key)finish(true);}}
      onChange={e=>{
        const current=gesture.current;
        if(!current)return;
        const raw=e.currentTarget.valueAsNumber;
        const next=skipZero&&raw===0?
          (typeof current.id==='number'?Math.sign(shown||1):shown<0?1:-1)*step:raw;
        current.next=next;
        setDraft(next);
        preview(next);
      }}/>
    {children(shown)}
  </>;
}
