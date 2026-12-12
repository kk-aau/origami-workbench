import {useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent,type PointerEvent,type RefObject} from 'react';

type Position={x:number;y:number};

export function useAuthorPanelPosition(panel:RefObject<HTMLElement|null>,visible:boolean){
  const [position,setPosition]=useState<Position|null>(null);
  const drag=useRef<{id:number;dx:number;dy:number}|null>(null);
  const clamp=(p:Position)=>{
    const el=panel.current,win=el?.ownerDocument.defaultView;
    if(!el||!win)return p;
    return {x:Math.max(4,Math.min(p.x,win.innerWidth-el.offsetWidth-4)),y:Math.max(4,Math.min(p.y,win.innerHeight-112))};
  };
  useLayoutEffect(()=>{
    const el=panel.current,win=el?.ownerDocument.defaultView;
    if(!visible||!el||!win)return;
    const adjust=()=>setPosition(p=>{
      if(!p)return p;
      const n=clamp(p);return n.x===p.x&&n.y===p.y?p:n;
    });
    const observer=new ResizeObserver(adjust);observer.observe(el);win.addEventListener('resize',adjust);adjust();
    return ()=>{observer.disconnect();win.removeEventListener('resize',adjust);drag.current=null;};
  },[visible,panel]);
  function down(e:PointerEvent<HTMLElement>){
    if(e.button!==0||!e.isPrimary||!panel.current||(e.target as Element).closest('button:not(.author-move)'))return;
    const rect=panel.current.getBoundingClientRect();
    drag.current={id:e.pointerId,dx:e.clientX-rect.left,dy:e.clientY-rect.top};
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e:PointerEvent<HTMLElement>){
    const start=drag.current;if(start?.id!==e.pointerId)return;
    setPosition(clamp({x:e.clientX-start.dx,y:e.clientY-start.dy}));
  }
  function end(e:PointerEvent<HTMLElement>){
    if(drag.current?.id===e.pointerId)drag.current=null;
  }
  function key(e:KeyboardEvent<HTMLButtonElement>){
    const delta:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const d=delta[e.key],rect=panel.current?.getBoundingClientRect();if(!d||!rect)return;
    e.preventDefault();e.stopPropagation();const unit=e.shiftKey?32:8;
    setPosition(clamp({x:rect.left+d[0]*unit,y:rect.top+d[1]*unit}));
  }
  const style:CSSProperties|undefined=position?{left:position.x,top:position.y,right:'auto',bottom:'auto',maxHeight:`calc(100dvh - ${position.y+4}px)`}:undefined;
  return {style,key,reset:()=>setPosition(null),dragProps:{onPointerDown:down,onPointerMove:move,onPointerUp:end,onLostPointerCapture:end,onPointerCancel:end}};
}
