import {useEffect,useMemo,useRef,useState} from 'react';
import type {Doc} from '../../core/types';
import {PROCESSING_ASSIGNMENTS,PROCESSING_COLORS,PROCESSING_LABELS} from '../../app/cpProcessingSettings';
import './HydrangeaPreview.css';
import HydrangeaFold from './HydrangeaFold';
import type {ComponentProps,ReactNode} from 'react';

function drawing(doc:Doc){
  // Keep sub-millimetre details and zero-span axes centred, even without a paper frame.
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  const groups=new Map(PROCESSING_ASSIGNMENTS.map(a=>[a,[] as string[]]));
  for(const {a:[x,y],b:[u,v],assignment} of doc.segments){
    left=Math.min(left,x,u);right=Math.max(right,x,u);
    top=Math.min(top,y,v);bottom=Math.max(bottom,y,v);
    groups.get(assignment)?.push(`M${x} ${y}L${u} ${v}`);
  }
  if(!doc.segments.length)left=right=top=bottom=0;
  const paths=Array.from(groups,([type,lines])=>({
    type,count:lines.length,d:lines.join(''),color:`var(--hyd-${type}, ${PROCESSING_COLORS[type]})`
  })).filter(p=>p.count);
  return {name:doc.name,cx:(left+right)/2,cy:(top+bottom)/2,w:right-left,h:bottom-top,paths};
}
type Drawing=ReturnType<typeof drawing>;
const fit={x:0,y:0,scale:1};
function zoom(view:typeof fit,factor:number,x=view.x,y=view.y){
  const scale=Math.max(.25,Math.min(128,view.scale*factor));
  return {scale,x:x+(view.x-x)*view.scale/scale,y:y+(view.y-y)*view.scale/scale};
}
function box(w:number,h:number,view=fit){
  const pad=(Math.max(w,h)||1)*.055;
  const width=(w+2*pad)/view.scale,height=(h+2*pad)/view.scale;
  return `${view.x-width/2} ${view.y-height/2} ${width} ${height}`;
}
function Lines({data,small=false}:{data:Drawing;small?:boolean}){
  return <g transform={`translate(${-data.cx} ${-data.cy})`} fill="none" strokeLinecap="round">
    {data.paths.map(p=><path key={p.type} d={p.d} stroke={p.color} strokeWidth={small?.75:1.35} vectorEffect="non-scaling-stroke"/>)}
  </g>;
}
export function UnitThumbnail({doc}:{doc:Doc}){
  const data=useMemo(()=>drawing(doc),[doc]);
  return <svg aria-hidden="true" className="hyd-cp-thumb" viewBox={box(data.w,data.h)}><Lines data={data} small/></svg>;
}

export default function HydrangeaPreview({cpOverlay,...props}:ComponentProps<typeof HydrangeaFold>&{cpOverlay?:ReactNode}){
  return <div className="hyd-cp-preview">
    <UnfoldedCP doc={props.doc} overlay={cpOverlay}/>
    <div className="hyd-cp-fold"><HydrangeaFold {...props}/></div>
  </div>;
}

function UnfoldedCP({doc,overlay}:{doc:Doc;overlay?:ReactNode}){
  const data=useMemo(()=>drawing(doc),[doc]);
  const [view,setView]=useState(fit);
  const stage=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;x:number;y:number;units:number;start:typeof fit}|null>(null);
  const reset=()=>{drag.current=null;setView(fit);};
  useEffect(reset,[doc.segments,doc.paper]);
  useEffect(()=>{
    const el=stage.current!;
    function wheel(e:WheelEvent){
      if(!(e.target instanceof SVGSVGElement))return;
      e.preventDefault();
      const matrix=e.target.getScreenCTM();
      if(!matrix||drag.current)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1);
      setView(v=>zoom(v,Math.exp(Math.max(-1,Math.min(1,-delta*.002))),p.x,p.y));
    }
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[]);
  const viewBox=box(data.w,data.h,view);
  return <div className="hyd-cp-stage">
      <div className="hyd-cp-panel" ref={stage}>
        <strong title={data.name}>展开 CP</strong>
        <svg role="img" aria-label={data.name+' 折痕图'} viewBox={viewBox} onDoubleClick={reset}
          onPointerDown={e=>{
            const matrix=e.currentTarget.getScreenCTM();
            if(e.button!==0||drag.current||!matrix?.a)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,units:1/matrix.a,start:view};
          }}
          onPointerMove={e=>{
            const d=drag.current;
            if(d?.id===e.pointerId)setView({...d.start,x:d.start.x+(d.x-e.clientX)*d.units,y:d.start.y+(d.y-e.clientY)*d.units});
          }}
          onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null;}}>
          <Lines data={data}/>
          {overlay&&<g transform={`translate(${-data.cx} ${-data.cy})`}>{overlay}</g>}
        </svg>
        <div className="hyd-cp-legend">
          {data.paths.map(p=><span key={p.type}><i style={{background:p.color}}/>{PROCESSING_LABELS[p.type]} {p.count}</span>)}
          {!data.paths.length&&'暂无折痕'}
        </div>
      </div>
    <div className="hyd-cp-tools">
      <button type="button" aria-label="缩小折痕图" disabled={view.scale<=.25} onClick={()=>setView(v=>zoom(v,.8))}>−</button>
      <span>{Math.round(view.scale*100)}%</span>
      <button type="button" aria-label="放大折痕图" disabled={view.scale>=128} onClick={()=>setView(v=>zoom(v,1.25))}>＋</button>
      <button type="button" onClick={reset}>适合画布</button>
    </div>
  </div>;
}
