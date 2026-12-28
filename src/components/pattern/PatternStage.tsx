import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import './PatternStage.css';

type Drag={pointer:number;start:number;span:number;previous:number|undefined;vertical:boolean};

/** Single instance of each view. Dragging the divider only changes layout. */
export default function PatternStage({children,preview}:{children:ReactNode;preview?:ReactNode}){
  const host=useRef<HTMLDivElement>(null);
  const drag=useRef<Drag|undefined>(undefined);
  const [size,measure]=useState([0,0]);
  const [side,setSide]=useState<number>();
  const [below,setBelow]=useState<number>();
  const stacked=size[0]<650&&size[1]>=405;
  const total=stacked?size[1]:size[0];
  const min=Math.min(stacked?183:219,total*.42);
  const max=Math.max(min,total-(stacked?210:Math.min(306,total*.48)));
  const prev=stacked?below:side;
  const clamp=(n:number)=>Math.round(Math.min(max,Math.max(min,n)));
  const span=clamp(prev??(stacked?Math.min(288,total*.4):Math.min(440,total*.345)));
  const set=stacked?setBelow:setSide;
  useLayoutEffect(()=>{
    const node=host.current!;
    const observer=new ResizeObserver(()=>measure([node.clientWidth,node.clientHeight]));
    observer.observe(node);
    measure([node.clientWidth,node.clientHeight]);
    return()=>observer.disconnect();
  },[]);
  function end(restore:boolean){
    const d=drag.current;if(!d)return;
    drag.current=undefined;
    if(restore)(d.vertical?setBelow:setSide)(d.previous);
  }
  useLayoutEffect(()=>{
    if(!preview){end(true);return;}
    const stop=()=>end(true);
    window.addEventListener('blur',stop);
    return()=>window.removeEventListener('blur',stop);
  },[!!preview,stacked]);
  const columns='minmax(0,1fr) 7px '+span+'px';
  return <div ref={host} className="ps-stage" data-dock={!preview?'none':stacked?'bottom':'right'}
    style={preview&&total?(stacked?{gridTemplateRows:columns}:{gridTemplateColumns:columns}):undefined}>
    {children}
    {preview&&<>
      <div role="separator" className="ps-splitter" aria-label="调整实时预览大小" title="拖动调整预览大小，双击复位"
        tabIndex={0} aria-valuenow={span} aria-valuemin={Math.round(min)} aria-valuemax={Math.round(max)}
        aria-orientation={stacked?'horizontal':'vertical'}
        onDoubleClick={()=>set(undefined)}
        onKeyDown={e=>{
          if(e.key==='Escape'&&drag.current)end(true);
          else if(e.key==='Home')set(clamp(min));
          else if(e.key==='End')set(clamp(max));
          else if(e.key===(stacked?'ArrowDown':'ArrowRight'))set(clamp(span-12));
          else if(e.key===(stacked?'ArrowUp':'ArrowLeft'))set(clamp(span+12));
          else return;
          e.preventDefault();e.stopPropagation();
        }}
        onPointerDown={e=>{
          if(e.button!==0||!e.isPrimary||drag.current)return;
          e.currentTarget.focus({preventScroll:true});
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current={pointer:e.pointerId,start:stacked?e.clientY:e.clientX,span,previous:prev,vertical:stacked};
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d||d.pointer!==e.pointerId)return;
          if(d.vertical!==stacked){end(true);return;}
          set(clamp(d.span+d.start-(stacked?e.clientY:e.clientX)));
        }}
        onPointerUp={e=>{if(drag.current?.pointer===e.pointerId)end(false);}}
        onLostPointerCapture={()=>end(true)} onPointerCancel={()=>end(true)}/>
      {preview}
    </>}
  </div>;
}
