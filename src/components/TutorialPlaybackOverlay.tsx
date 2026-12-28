import {useId,useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import type {LocalPlayback} from '../tutorial/localPlayback';
import type {Point} from '../core/types';
import {guideLayout,guideRoute,screenShapes,shapeAnchor,type Box,type ScreenShape} from '../tutorial/overlayGeometry';
import {bounds} from '../tutorial/targets/cp';
import {Marker,Guide,StrokeTarget,TextCards} from './TutorialOverlayItems';
import type {ModuleSpec} from '../tutorial/contracts';
import {idleStroke,modelPoint,strokeCue,strokeGuide,type StrokeCue,type StrokeSample} from '../tutorial/strokeHints';
import {useStrokeFeedback} from './useStrokeFeedback';
import './TutorialPlayback.css';
import {usePlaybackToolClearance} from '../tutorial/playbackToolClearance';

function path(rings:ScreenShape){return rings.map(r=>r.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')+(r.length>2?'Z':'')).join(' ');}
function paint(rings:ScreenShape,fill:string,stroke:string,width:number,dash?:string,fillOpacity=1){
  if(rings[0]?.length===1){const [x,y]=rings[0][0];return <circle cx={x} cy={y} r={5} fill={fill} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={width}/>;}
  return <path d={path(rings)} fillRule="evenodd" fill={rings[0]?.length>2?fill:'none'} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={dash}/>;
}
function LiveStroke({port,children}:{port:LocalPlayback;children:(s:StrokeSample)=>React.ReactNode}){
  return children(useStrokeFeedback(port.element,port));
}
export function TutorialPlaybackOverlay({port,drawingStep}:{port:LocalPlayback;drawingStep?:ModuleSpec}){
  const id=useId().replace(/:/g,'')+'-tutorial-mask',owner=port.element.ownerDocument;
  const media=owner.defaultView!.matchMedia('(prefers-reduced-motion: reduce)');
  const [motion,setMotion]=useState(()=>!media.matches&&!owner.hidden);
  useEffect(()=>{const change=()=>setMotion(!media.matches&&!owner.hidden);change();media.addEventListener('change',change);owner.addEventListener('visibilitychange',change);return ()=>{media.removeEventListener('change',change);owner.removeEventListener('visibilitychange',change);};},[owner]);
  const boundsRect=port.bounds,win=owner.defaultView!;
  let left=Math.max(0,boundsRect.left),top=Math.max(0,boundsRect.top),right=Math.min(win.innerWidth,boundsRect.right),bottom=Math.min(win.innerHeight,boundsRect.bottom);
  for(let el=port.element.parentElement;el;el=el.parentElement){const css=win.getComputedStyle(el);if(!/(auto|scroll|hidden|clip)/.test(css.overflowX+' '+css.overflowY))continue;
    const b=el.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(css.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right);}if(/auto|scroll|hidden|clip/.test(css.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}}
  const width=right-left,height=bottom-top;
  const rows=[...port.layers].sort((a,b)=>a.binding.order-b.binding.order).map(row=>{
    const shapes=screenShapes(row.targets,row.spec.geometryMode==='union');
    return {...row,shapes,anchors:shapes.map(shapeAnchor)};
  });
  const stops=rows.flatMap(row=>row.targets.flatMap(target=>
    target.status==='resolved'&&target.geometry.space==='model'
      ?screenShapes([target],false).flatMap(shape=>shape[0].length===2?[...shape[0],shapeAnchor(shape)]:[shapeAnchor(shape)])
      :[]));
  usePlaybackToolClearance(port.element,{x:left,y:top,width,height},stops);
  if(width<=0||height<=0)return null;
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
    return {approach:!!row.guideOrigin,row,points,layout};
  });
  const notes=rows.filter(r=>r.spec.kind==='text');
  // The narrow CP card owns the real target, but is too small to hold
  // the caption as well. Keep both projections in the same window.
  const shelf=notes.length?port.element.closest('.diagram-cp-shelf'):null;
  const drawingArea=shelf?.closest('.diagram-body')?.querySelector('.diagram-drawing');
  const drawing=(drawingArea?.querySelector('svg[data-diagram-model]')??drawingArea)?.getBoundingClientRect();
  const rail=shelf?.getBoundingClientRect();
  const noteLeft=drawing?Math.max(0,drawing.left)+10:0;
  const noteTop=drawing?Math.max(0,drawing.top)+10:0;
  const noteWidth=drawing&&rail?Math.min(drawing.right,rail.left,win.innerWidth)-noteLeft-10:0;
  const noteHeight=drawing?Math.min(drawing.bottom,control?.top??win.innerHeight,win.innerHeight)-noteTop-14:0;
  const outside=noteWidth>145&&noteHeight>100?{x:noteLeft,y:noteTop,width:noteWidth,height:noteHeight}:undefined;
  const tolerance=Number(drawingStep?.config.tolerance??0);
  const relevant=(key:string)=>drawingStep&&(!drawingStep.targetIds.length||drawingStep.targetIds.includes(key));
  const targets=new Map(rows.flatMap(row=>row.targets.flatMap((ref,i)=>{
    const model=modelPoint(ref);
    if(!model||!relevant(row.binding.targetIds[i]))return [];
    const anchor=shapeAnchor(screenShapes([ref],false)[0]);
    return [[anchor.join(','),{ref,anchor}]] as const;
  })));
  const render=(sample:StrokeSample)=>{
    const cues=new Map<string,{anchor:Point;cue:StrokeCue}>();
    for(const [key,{ref,anchor}] of targets){
      const cue=strokeCue(sample,ref,tolerance);
      if(cue)cues.set(key,{anchor,cue});
    }
    const yielding=(shape:ScreenShape)=>shape[0].length===1&&cues.has(shape[0][0].join(','));
    const guideNodes=guides.map(({row,approach,layout,points})=>({
      approach,node:<Guide key={row.binding.moduleId} spec={row.spec} points={points} layout={layout} motion={motion}
        stroke={row.binding.targetIds.some(relevant)?strokeGuide(sample,row.targets,points,tolerance):undefined}/>
    }));
  return createPortal(<><div data-tutorial-overlay="" className="tutorial-playback-overlay" style={{left,top,width,height}} aria-hidden={undefined}>
    <svg width={width} height={height} viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true">
    {mask&&<><defs><mask id={id} maskUnits="userSpaceOnUse" x={left} y={top} width={width} height={height}>
      <rect x={left} y={top} width={width} height={height} fill="white"/>
      {sample.pointer&&<circle cx={sample.pointer[0]} cy={sample.pointer[1]} r={22} fill="black"/>}
      {[...cues].map(([key,{anchor}])=><circle key={key} cx={anchor[0]} cy={anchor[1]} r={18} fill="black"/>)}
      {holes.flatMap(row=>row.shapes.map((shape,i)=><g key={row.binding.moduleId+i}>{paint(shape,'black','black',(shape[0].length===2?8:0)+2*Number(row.spec.padding??0))}</g>))}
    </mask></defs><rect data-tutorial-mask="" x={left} y={top} width={width} height={height} fill={String(mask.spec.maskColor)} opacity={Number(mask.spec.opacity)} mask={'url(#'+id+')'}/></>}
    {highlights.map(({spec:s,shapes,binding})=><g key={binding.moduleId} data-highlight={binding.moduleId} data-effect={motion?String(s.animation):'none'} style={{animationDuration:1/Number(s.frequency)+'s',animationIterationCount:s.loops?Number(s.loops):'infinite','--tutorial-min':1-Number(s.amplitude),'--tutorial-dash-shift':(-12-24*Number(s.amplitude))} as React.CSSProperties}>
      {shapes.map((shape,i)=>yielding(shape)?null:<g key={i}>{shape[0].length===2&&s.fill===true&&<path d={path(shape)} stroke={String(s.fillColor)} opacity={Number(s.fillOpacity)} fill="none" strokeWidth={Number(s.width)+5} strokeLinecap="round"/>}{paint(shape,s.fill?String(s.fillColor):'none',s.outline?String(s.color):'none',Number(s.width),s.dash||s.animation==='marching-dash'?'7 5':undefined,Number(s.fillOpacity))}</g>)}</g>)}
    {rows.filter(r=>r.spec.kind==='marker'||r.spec.kind==='foldGuide').map(row=><Marker key={row.binding.moduleId} row={row}/>)}
    {mask?.spec.mask==='spotlight'&&holes.flatMap(row=>row.shapes.map((s,i)=>yielding(s)?null:<g key={row.binding.moduleId+i} opacity=".5">{paint(s,'none','#ffffff',1)}</g>))}
    {guideNodes.map(g=>!g.approach&&g.node)}
    {[...cues].map(([key,{anchor,cue}])=><StrokeTarget key={key} point={anchor} cue={cue}/>)}
    </svg>
    {!outside&&<TextCards emphasis={emphasis} rows={notes} view={view} control={control} pointer={sample.pointer}/>}
    </div>
    {outside&&<div data-tutorial-captions="" className="tutorial-playback-overlay"
      style={{left:outside.x,top:outside.y,width:outside.width,height:outside.height}}>
      <TextCards emphasis={emphasis} rows={notes} view={outside} control={control}/>
    </div>}
    {guides.some(g=>g.approach)&&<svg aria-hidden="true" width={win.innerWidth} height={win.innerHeight} style={{position:'fixed',inset:0,pointerEvents:'none',zIndex:1100}}>
      {guideNodes.map(g=>g.approach&&g.node)}
    </svg>}</>,owner.body);
  };
  return targets.size?<LiveStroke port={port}>{render}</LiveStroke>:render(idleStroke);
}
