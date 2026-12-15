import {useEffect,useRef,type PointerEvent,type RefObject} from 'react';
import {startGesture} from '../../ui/gestures';
import {crossedThreshold,type PaletteAction} from './graphGesture';

interface Props {
  type:string;label:string;disabled:boolean;hint?:string;add:(type:string)=>void;
  canvas:RefObject<PaletteAction|null>;
}

export function PaletteButton({type,label,disabled,hint,add,canvas}:Props){
  const drag=useRef<{
    id:number;x:number;y:number;moving:boolean;button:HTMLButtonElement;end:()=>void;
  }|null>(null);
  const suppressClick=useRef(false);
  function clear(){
    const d=drag.current;
    if(!d)return;
    drag.current=null;
    suppressClick.current=true;
    d.end();
    if(d.button.hasPointerCapture(d.id))d.button.releasePointerCapture(d.id);
    canvas.current?.();
  }
  useEffect(()=>clear,[disabled,canvas]);
  function down(e:PointerEvent<HTMLButtonElement>){
    if(!canvas.current||!e.isPrimary||e.button!==0||drag.current)return;
    suppressClick.current=false;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moving:false,button:e.currentTarget,
      end:startGesture(e,'drag',{cancel:clear})};
  }
  function track(e:PointerEvent<HTMLButtonElement>,up=false){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const point={type,label,x:e.clientX,y:e.clientY};
    d.moving ||= crossedThreshold(d,point);
    if(up){
      clear();
      if(d.moving)canvas.current?.(point,true);
      else if(d.button.contains(document.elementFromPoint(point.x,point.y)))suppressClick.current=false;
    }else if(d.moving)canvas.current?.(point);
  }
  const action='单击添加，或拖到画布放置';
  return <button disabled={disabled} data-palette={type} draggable={false} title={hint?hint+' · '+action:action}
    onDragStart={e=>e.preventDefault()} onPointerDown={down} onPointerMove={e=>track(e)}
    onPointerUp={e=>track(e,true)} onLostPointerCapture={e=>{if(e.pointerId===drag.current?.id)clear();}}
    onPointerCancel={e=>{if(e.pointerId===drag.current?.id)clear();}}
    onClick={e=>{if(e.detail===0||(!suppressClick.current&&e.detail===1))add(type);}}>
    {label}
  </button>;
}
