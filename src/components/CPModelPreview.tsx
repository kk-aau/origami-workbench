import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {placementMatrix,type CPPlacement,type PlacementSource} from '../app/cpPlacement';
import {PROCESSING_COLORS} from '../app/cpProcessingSettings';
import {generatedAssignment} from '../app/drawingSwap';
import {circleCircleIntersections,circleLineIntersections} from '../app/circleConstructions';
import {distance,pointOnSegment,segmentIntersection} from '../core/geometry';
import {overlappingSegmentPairs} from '../core/segmentPairs';
import type {Doc,Point} from '../core/types';
import './CPModelPreview.css';

const origin:Point=[0,0];
const local=(p:Point,c:Point):Point=>[p[0]-c[0],p[1]-c[1]];
function frame(doc:Doc){
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
  function add([x,y]:Point,d=0){
    l=Math.min(l,x-d);t=Math.min(t,y-d);r=Math.max(r,x+d);b=Math.max(b,y+d);
  }
  for(const s of doc.segments)if(!s.localCPFrame){add(s.a);add(s.b);}
  for(const c of doc.objects??[])if(c.kind==='circle')add(c.center,c.radius);
  if(l===Infinity)l=t=r=b=0;
  const center:Point=[(l+r)/2,(t+b)/2],pad=(Math.max(r-l,b-t)||1)*.08;
  return {center,w:r-l+pad*2,h:b-t+pad*2};
}

// Batch by paint, keeping all geometry independent of the cursor and camera.
const ModelPaths=memo(function ModelPaths({doc,center=origin,boundary='keep',swap=false,includeAuxiliary=true,width=1.35}:{
  doc:Doc;center?:Point;width?:number;
}&Partial<Pick<CPPlacement,'swap'|'boundary'|'includeAuxiliary'>>){
  const paths=new Map<string,string[]>();
  function add(color:string,d:string){
    const group=paths.get(color);
    if(group)group.push(d);else paths.set(color,[d]);
  }
  for(const s of doc.segments){
    if(s.localCPFrame||(s.assignment==='B'&&boundary==='omit')||(s.assignment==='A'&&!includeAuxiliary))continue;
    const type=s.assignment==='B'&&boundary==='auxiliary'?'A':generatedAssignment(s.assignment,swap);
    const color=(s.assignment==='A'&&s.displayColor)||`var(--cp-model-${type},${PROCESSING_COLORS[type]})`;
    add(color,`M${local(s.a,center)}L${local(s.b,center)}`);
  }
  if(includeAuxiliary)for(const c of doc.objects??[])if(c.kind==='circle'){
    const [x,y]=local(c.center,center),r=c.radius;
    add(c.color,`M${x-r},${y}a${r},${r} 0 1 0 ${2*r},0a${r},${r} 0 1 0 ${-2*r},0Z`);
  }
  return <g fill="none" strokeLinecap="round" strokeWidth={width}>
    {Array.from(paths,([stroke,parts])=><path key={stroke} stroke={stroke} vectorEffect="non-scaling-stroke" d={parts.join('')}/>)}
  </g>;
});

export function CPModelThumb({doc}:{doc:Doc}){
  const {center,w,h}=useMemo(()=>frame(doc),[doc]);
  return <svg className="cp-model-thumb" width="48" height="48" aria-hidden="true" viewBox={`${-w/2} ${-h/2} ${w} ${h}`}>
    <ModelPaths doc={doc} center={center} width={.8}/>
  </svg>;
}

function Marker({p,units,label}:{p:Point;units:number;label:'A'|'B'}){
  return <g transform={`translate(${p}) scale(${units})`} fill={label==='A'?'var(--accent)':'var(--warn)'} stroke="var(--paper)">
    <circle r="5" strokeWidth="2"/>
    <text x="7" y="-6" fontSize="13" fontWeight="700" strokeWidth="3" paintOrder="stroke">{label}</text>
  </g>;
}

export function CPPlacementGhost({source,pose,units,showAnchor=true}:{source:PlacementSource;pose:CPPlacement;units:number;showAnchor?:boolean}){
  return <g pointerEvents="none" data-cp-insert-geometry="true" className="cp-model-ghost">
    <g transform={`matrix(${placementMatrix(pose).join(' ')})`} opacity={.83}>
      <ModelPaths doc={source.doc} swap={pose.swap} boundary={pose.boundary} includeAuxiliary={pose.includeAuxiliary}/>
    </g>
    {showAnchor&&<Marker p={pose.at} units={units} label="A"/>}
  </g>;
}

// Only intersect primitives that enter the pick radius. Preserve original endpoints.
export function pickModelPoint({doc,bounds,center}:PlacementSource,p:Point,radius:number,auxiliary:boolean){
  let best:Point|undefined,limit=radius;
  function offer(q:Point){
    const d=distance(p,q);
    if(d<limit){best=q;limit=d;}
  }
  const near=doc.segments.filter(s=>{
    if(!auxiliary&&s.assignment==='A')return false;
    offer(s.a);offer(s.b);
    return pointOnSegment(p,s,radius);
  });
  const {minX,minY,maxX,maxY}=bounds;
  offer(center);
  for(const x of [minX,maxX])for(const y of [minY,maxY])offer([x,y]);
  const circles=(auxiliary?doc.objects??[]:[]).filter(o=>o.kind==='circle').filter(c=>{
    offer(c.center);return Math.abs(distance(p,c.center)-c.radius)<=radius;
  });
  for(const [i,j] of overlappingSegmentPairs(near,0)){
    const hit=segmentIntersection(near[i],near[j],0);
    if(hit&&hit.t>0&&hit.t<1&&hit.u>0&&hit.u<1)offer(hit.point);
  }
  circles.forEach((c,i)=>{
    for(const s of near)circleLineIntersections(c,s).forEach(offer);
    for(let j=0;j<i;j++)circleCircleIntersections(c,circles[j]).forEach(offer);
  });
  return best;
}

type Props={source:PlacementSource;anchor:Point;reference?:Point;onAnchor:(p:Point)=>void;onReference?:(p:Point)=>void}
  &Partial<Pick<CPPlacement,'rotation'|'swap'|'boundary'|'includeAuxiliary'>>;
const fit={x:0,y:0,z:1};
function zoom(v:typeof fit,k:number,x=v.x,y=v.y){
  const z=Math.max(.25,Math.min(1e6,v.z*k));
  return {x:x+(v.x-x)*v.z/z,y:y+(v.y-y)*v.z/z,z};
}
export default function CPModelPreview({source,anchor,reference,onAnchor,onReference,
  rotation=0,swap=false,boundary='keep',includeAuxiliary=true}:Props){
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:number;x:number;y:number;start:typeof fit;moved:boolean}|null>(null);
  const [size,setSize]=useState([410,280]);
  const [view,setView]=useState(fit);
  const [selectB,setSelectB]=useState(false),[warning,setWarning]=useState('');
  const {center,w:rawW,h:rawH}=useMemo(()=>frame(source.doc),[source.doc]);
  // Fit the rotated frame; convert picks back to exact source coordinates.
  const degrees=Number.isFinite(rotation)?rotation%360:0;
  const [cos,sin]=placementMatrix({at:origin,anchor:origin,scale:1,rotation:degrees,swap,boundary,includeAuxiliary});
  const w=rawW*Math.abs(cos)+rawH*Math.abs(sin),h=rawW*Math.abs(sin)+rawH*Math.abs(cos);
  const units=Math.max(w/size[0],h/size[1])/view.z;
  const rotated=([x,y]:Point):Point=>[x*cos-y*sin,x*sin+y*cos];
  const a=rotated(local(anchor,center)),b=onReference&&reference?rotated(local(reference,center)):undefined;
  const paper=useMemo(()=>source.doc.segments.filter(s=>s.assignment==='B')
    .map(s=>'M'+local(s.a,center)+'L'+local(s.b,center)).join(''),[source.doc,center]);
  const centers=useMemo(()=>source.doc.objects?.filter(o=>o.kind==='circle').map(c=>{
    const [x,y]=local(c.center,center);
    return `M${x},${y}h0`;
  }).join(''),[source.doc,center]);
  useLayoutEffect(()=>{setView(fit);drag.current=null;},[source.doc]);
  useEffect(()=>{setSelectB(false);setWarning('');},[source.doc,!!onReference]);
  useLayoutEffect(()=>{
    const el=svg.current!;
    const resize=new ResizeObserver(([{contentRect:r}])=>{if(r.width&&r.height)setSize([r.width,r.height]);});
    resize.observe(el);
    function wheel(e:WheelEvent){
      e.preventDefault();
      const matrix=el.getScreenCTM();
      if(!matrix||drag.current)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1);
      setView(v=>zoom(v,Math.exp(Math.max(-1,Math.min(1,-delta*.002))),p.x,p.y));
    }
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{resize.disconnect();el.removeEventListener('wheel',wheel);};
  },[]);
  function choose(p?:Point){
    if(!p){setWarning('请点选端点、交点、圆心或纸角');return;}
    const other=selectB?anchor:reference;
    if(onReference&&other&&distance(p,other)===0){setWarning('A 与 B 不能重合');return;}
    setWarning('');
    if(selectB&&onReference)onReference(p);
    else {onAnchor(p);if(onReference)setSelectB(true);}
  }
  return <div className="cp-model-preview">
    <div className="cp-model-controls">
      {onReference?<><button type="button" aria-pressed={!selectB} onClick={()=>{setSelectB(false);setWarning('');}}>基点 A</button>
        <button type="button" aria-pressed={selectB} onClick={()=>{setSelectB(true);setWarning('');}}>方向 B</button></>:<strong>基点 A</strong>}
      <button type="button" onClick={()=>choose(source.center)}>居中</button>
      <button type="button" aria-label="缩小模型" onClick={()=>setView(v=>zoom(v,.8))}>缩小</button>
      <button type="button" aria-label="放大模型" onClick={()=>setView(v=>zoom(v,1.25))}>放大</button>
      <button type="button" onClick={()=>setView(fit)}>适配</button>
    </div>
    <svg ref={svg} aria-label={source.doc.name+' 原图选点'} viewBox={`${view.x-w/view.z/2} ${view.y-h/view.z/2} ${w/view.z} ${h/view.z}`}
      onPointerDown={e=>{
        if(drag.current||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:view,moved:false};
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if(!d||d.id!==e.pointerId)return;
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(!d.moved&&Math.hypot(dx,dy)<3)return;
        d.moved=true;
        setView({...d.start,x:d.start.x-dx*units,y:d.start.y-dy*units});
      }}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null;}}
      onPointerUp={e=>{
        const d=drag.current;
        if(!d||d.id!==e.pointerId)return;
        drag.current=null;
        const matrix=e.currentTarget.getScreenCTM();
        if(d.moved||!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        choose(pickModelPoint(source,[p.x*cos+p.y*sin+center[0],p.y*cos-p.x*sin+center[1]],(e.pointerType==='touch'?16:10)/matrix.a,includeAuxiliary));
      }}>
      <g transform={'rotate('+degrees+')'}>
        {paper&&boundary==='omit'&&<path d={paper} stroke="var(--muted)" strokeWidth="1" strokeDasharray="5 4" fill="none" vectorEffect="non-scaling-stroke"/>}
        <ModelPaths doc={source.doc} center={center} swap={swap} boundary={boundary} includeAuxiliary={includeAuxiliary}/>
        {includeAuxiliary&&centers&&<path d={centers} stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>}
      </g>
      {b&&<><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--accent)" strokeWidth="1.6" strokeDasharray="5 4" vectorEffect="non-scaling-stroke"/>
        <Marker p={b} units={units} label="B"/></>}
      <Marker p={a} units={units} label="A"/>
    </svg>
    <div role="status" className={warning?'warning':''}>{warning||`点选${selectB?'方向点 B':'基点 A'} · 拖动平移 · 滚轮缩放${paper&&boundary==='omit'?' · 虚线纸边仅供定位':''}`}</div>
  </div>;
}
