import {useCallback,useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type PointerEvent,type RefObject} from 'react';
import {captureGesture} from './gestures';

type Position={x:number;y:number};

/** A fixed picker uses client coordinates. An in-workspace card uses the
 * same grab point, relative to its containing block, even after a resize. */
export function usePanelPosition(panel:RefObject<HTMLElement|null>,visible:boolean,container?:RefObject<HTMLElement|null>){
  const [position,setPosition]=useState<Position|null>(null);
  const drag=useRef<{id:number;dx:number;dy:number}|null>(null);
  const clamp=useCallback((p:Position)=>{
    const el=panel.current,win=el?.ownerDocument.defaultView;
    if(!el||!win)return p;
    const w=container?.current?.clientWidth??win.innerWidth,h=container?.current?.clientHeight??win.innerHeight;
    return {x:Math.max(4,Math.min(p.x,w-el.offsetWidth-4)),y:Math.max(4,Math.min(p.y,h-el.offsetHeight-4))};
  },[panel,container]);
  const placeAt=useCallback((x:number,y:number)=>{
    const bounds=container?.current?.getBoundingClientRect();
    setPosition(clamp({x:x-(bounds?.left??0),y:y-(bounds?.top??0)}));
  },[container,clamp]);
  useLayoutEffect(()=>{
    const el=panel.current,win=el?.ownerDocument.defaultView;
    if(!visible||!el||!win){setPosition(null);return;}
    const adjust=()=>setPosition(p=>{
      if(!p)return p;
      const n=clamp(p);return n.x===p.x&&n.y===p.y?p:n;
    });
    const observer=new ResizeObserver(adjust);observer.observe(el);
    if(container?.current)observer.observe(container.current);
    win.addEventListener('resize',adjust);adjust();
    return ()=>{observer.disconnect();win.removeEventListener('resize',adjust);drag.current=null;};
  },[visible,panel,container,clamp]);
  function down(e:PointerEvent<HTMLElement>){
    if(e.button!==0||!e.isPrimary||!panel.current||drag.current)return;
    const rect=panel.current.getBoundingClientRect();
    drag.current={id:e.pointerId,dx:e.clientX-rect.left,dy:e.clientY-rect.top};
    e.preventDefault();
    captureGesture(e,'drag',()=>{drag.current=null;setPosition(position);});
  }
  function move(e:PointerEvent<HTMLElement>){
    const start=drag.current;if(start?.id!==e.pointerId)return;
    placeAt(e.clientX-start.dx,e.clientY-start.dy);
  }
  function end(e:PointerEvent<HTMLElement>){
    if(drag.current?.id===e.pointerId)drag.current=null;
  }
  function key(e:KeyboardEvent<HTMLElement>){
    if(e.key==='Home'){e.preventDefault();e.stopPropagation();setPosition(null);return;}
    const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const d=delta[e.key],rect=panel.current?.getBoundingClientRect();if(!d||!rect)return;
    e.preventDefault();e.stopPropagation();const unit=e.shiftKey?1:8;
    placeAt(rect.left+d[0]*unit,rect.top+d[1]*unit);
  }
  const style:CSSProperties|undefined=position?{left:position.x,top:position.y,right:'auto',bottom:'auto',transform:'none'}:undefined;
  return {style,key,placeAt,drag,reset:()=>setPosition(null),dragProps:{onPointerDown:down,onPointerMove:move,onPointerUp:end,onLostPointerCapture:end,onPointerCancel:end}};
}
