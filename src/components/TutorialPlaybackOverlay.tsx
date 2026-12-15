import {useId,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import type {LocalPlayback} from '../tutorial/localPlayback';
import type {Point} from '../core/types';
import {guideLayout,guideRoute,screenShapes,shapeAnchor,type Box,type ScreenShape} from '../tutorial/overlayGeometry';
import {bounds} from '../tutorial/targets/cp';
import {Marker,Guide,TextCards} from './TutorialOverlayItems';
import './TutorialPlayback.css';

function path(rings:ScreenShape){return rings.map(r=>r.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')+(r.length>2?'Z':'')).join(' ');}
function paint(rings:ScreenShape,fill:string,stroke:string,width:number,dash?:string,fillOpacity=1){
  if(rings[0]?.length===1){const [x,y]=rings[0][0];return <circle cx={x} cy={y} r={5} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={width}/>;}
  return <path d={path(rings)} fillRule="evenodd" fill={rings[0]?.length>2?fill:'none'} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash}/>;
}
export function TutorialPlaybackOverlay({port}:{port:LocalPlayback}){
  const id=useId().replace(/:/g,'')+'-tutorial-mask',owner=port.element.ownerDocument;
  const media=owner.defaultView!.matchMedia('(prefers-reduced-motion: reduce)');
  const [motion,setMotion]=useState(()=>!media.matches&&!owner.hidden);
  useEffect(()=>{const change=()=>setMotion(!media.matches&&!owner.hidden);change();media.addEventListener('change',change);owner.addEventListener('visibilitychange',change);return ()=>{media.removeEventListener('change',change);owner.removeEventListener('visibilitychange',change);};},[owner]);
  const boundsRect=port.bounds,win=owner.defaultView!;
  let left=Math.max(0,boundsRect.left),top=Math.max(0,boundsRect.top),right=Math.min(win.innerWidth,boundsRect.right),bottom=Math.min(win.innerHeight,boundsRect.bottom);
  for(let el=port.element.parentElement;el;el=el.parentElement){const css=win.getComputedStyle(el);if(!/(auto|scroll|hidden|clip)/.test(css.overflowX+' '+css.overflowY))continue;
    const b=el.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(css.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right);}if(/auto|scroll|hidden|clip/.test(css.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}}
  const width=right-left,height=bottom-top;
  if(width<=0||height<=0)return null;
  const rows=[...port.layers].sort((a,b)=>a.binding.order-b.binding.order).map(row=>{
    const shapes=screenShapes(row.targets,row.spec.geometryMode==='union');
    return {...row,shapes,anchors:shapes.map(shapeAnchor)};
  });
  const highlights=rows.filter(r=>r.spec.kind==='highlight'),holes=rows.filter(r=>r.spec.kind==='mask'||r.spec.kind==='highlight');
  const visibleHole=holes.some(row=>row.shapes.some(shape=>{
    const [x,y,r,b]=bounds(shape.flat()),pad=Number(row.spec.padding??0)+(shape[0].length<=2?5:0);
    return r+pad>=left&&x-pad<=right&&b+pad>=top&&y-pad<=bottom;
  }));
  const mask=visibleHole?holes.filter(r=>r.spec.mask!=='off'&&r.shapes.length).sort((a,b)=>Number(b.spec.priority)-Number(a.spec.priority))[0]:undefined;
  const view={x:left,y:top,width,height},control=owner.querySelector('[data-play-status]')?.getBoundingClientRect();
  const emphasis=highlights.flatMap(row=>row.shapes.map(shape=>{
    const [x,y,r,b]=bounds(shape.flat());return {x:x-5,y:y-5,width:r-x+10,height:b-y+10};
  }));
  const blocked:Box[]=control?[control]:[];
  if(rows.some(r=>r.spec.kind==='text'||r.spec.gesture==='drag')){
    for(const el of owner.querySelectorAll('.diagram-canvas-actions,.diagram-cp-zoom,.canvas-view-controls')){
      const rect=el.getBoundingClientRect();
      if(!rect.width||!rect.height||rect.right<left||rect.left>right||rect.bottom<top||rect.top>bottom)continue;
      const box={x:rect.left-6,y:rect.top-6,width:rect.width+12,height:rect.height+12};
      blocked.push(box);
      emphasis.push(box);
    }
  }
  const guides=rows.filter(r=>r.spec.kind==='mouseGuide').map(row=>{
    const points=guideRoute(row.targets,row.spec.path as Point[],row.guideOrigin);
    const layout=guideLayout(points,row.spec.gesture==='drag',view,blocked);
    emphasis.push(...layout.occupied);
    blocked.push(...layout.occupied);
    return {approach:!!row.guideOrigin,node:<Guide key={row.binding.moduleId} spec={row.spec} points={points} layout={layout} motion={motion}/>};
  });
  return createPortal(<><div data-tutorial-overlay="" className="tutorial-playback-overlay" style={{left,top,width,height}} aria-hidden={undefined}>
    <svg width={width} height={height} viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true">
    {mask&&<><defs><mask id={id} maskUnits="userSpaceOnUse" x={left} y={top} width={width} height={height}>
      <rect x={left} y={top} width={width} height={height} fill="white"/>
      {holes.flatMap(row=>row.shapes.map((shape,i)=><g key={row.binding.moduleId+i}>{paint(shape,'black','black',(shape[0].length===2?8:0)+2*Number(row.spec.padding??0))}</g>))}
    </mask></defs><rect data-tutorial-mask="" x={left} y={top} width={width} height={height} fill={String(mask.spec.maskColor)} opacity={Number(mask.spec.opacity)} mask={'url(#'+id+')'}/></>}
    {highlights.map(({spec:s,shapes,binding})=><g key={binding.moduleId} data-highlight={binding.moduleId} data-effect={motion?String(s.animation):'none'} style={{animationDuration:1/Number(s.frequency)+'s',animationIterationCount:s.loops?Number(s.loops):'infinite','--tutorial-min':1-Number(s.amplitude),'--tutorial-dash-shift':(-12-24*Number(s.amplitude))} as React.CSSProperties}>
      {shapes.map((shape,i)=><g key={i}>{shape[0].length===2&&s.fill===true&&<path d={path(shape)} stroke={String(s.fillColor)} opacity={Number(s.fillOpacity)} fill="none" strokeWidth={Number(s.width)+5} strokeLinecap="round"/>}{paint(shape,s.fill?String(s.fillColor):'none',s.outline?String(s.color):'none',Number(s.width),s.dash||s.animation==='marching-dash'?'7 5':undefined,Number(s.fillOpacity))}</g>)}</g>)}
    {rows.filter(r=>r.spec.kind==='marker'||r.spec.kind==='foldGuide').map(row=><Marker key={row.binding.moduleId} row={row}/>)}
    {mask?.spec.mask==='spotlight'&&holes.flatMap(row=>row.shapes.map((s,i)=><g key={row.binding.moduleId+i} opacity=".5">{paint(s,'none','#ffffff',1)}</g>))}
    {guides.map(g=>!g.approach&&g.node)}
    </svg>
    <TextCards emphasis={emphasis} rows={rows.filter(r=>r.spec.kind==='text')} view={view} control={control}/>
    </div>
    {guides.some(g=>g.approach)&&<svg aria-hidden="true" width={win.innerWidth} height={win.innerHeight} style={{position:'fixed',inset:0,pointerEvents:'none',zIndex:1100}}>
      {guides.map(g=>g.approach&&g.node)}
    </svg>}</>,owner.body);
}
