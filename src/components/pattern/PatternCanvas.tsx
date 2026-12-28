import {memo,useEffect,useId,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import {arrayMesh} from '../../app/pattern/array';
import {solveSketch,applySolution} from '../../app/pattern/constraints';
import {evaluateScalar} from '../../app/pattern/expressions';
import type {EditorProps,Mesh,PatternDocument,Tool,Values,XY} from '../../app/pattern/model';
import type {DesignControlsProps} from '../../app/pattern/fieldTypes';
import PatternFieldOverlay,{beginField,updateField,type FieldGesture} from './PatternFieldOverlay';
import {distance,drawPrimitive,extendLine,fitPattern,fixed,gridPitch,inBox,minus,movePoints,plus,relatedPoints,
  screen,selectedIds,setVector,snapSite,world,zoomAt,type Coords,type Site,type Viewport} from '../../app/pattern/viewport';
import './PatternCanvas.css';
import './PatternFieldOverlay.css';

type CanvasProps=EditorProps & {
 fitToken:number;preview?:PatternDocument;grid:boolean;snap:boolean;
 onSolveMove?:(doc:PatternDocument,pinned:string[])=>void;
 onDraftChange?:(draft?:PatternDocument)=>void;
 design?:DesignControlsProps;
 solving?:boolean;
};
type Axis='U'|'V';
type Picture={doc:PatternDocument;coords:Coords;mesh?:Mesh;values:Values};
type Gesture={
 pointer:number;start:XY;view:Viewport;extend:boolean;
} & ({type:'pan'}|{type:'draw'}|{type:'box'}|{type:'field';edit:FieldGesture}|
 {type:'move';id:string;ids:string[];anchor:XY}|{type:'vector';axis:Axis;from:XY;tip:XY});

const errorText=(err:unknown)=>err instanceof Error?err.message:String(err);
const list=(points:XY[])=>points.map(p=>p.join(',')).join(' ');
const local=(svg:SVGSVGElement,e:{clientX:number;clientY:number}):XY=>{
 const rect=svg.getBoundingClientRect();
 return [e.clientX-rect.left,e.clientY-rect.top];
};
const decimal=(value:number)=>String(Number(value.toPrecision(6)));
const isDrawing=(tool:Tool)=>tool!=='select'&&tool!=='pan';

const Grid=memo(function Grid({view,blank}:{view:Viewport;blank:boolean}){
 const id=useId(),[x,y]=view.origin,d=view.scale*gridPitch(view.scale),s=view.scale;
 return <g className="pc-grid" pointerEvents="none">
  <defs>
   <pattern id={id} x={x%(5*d)} y={y%(5*d)} width={5*d} height={5*d} patternUnits="userSpaceOnUse">
    {[1,2,3,4].map(i=><path key={i} d={'M'+(i*d)+' 0v'+5*d+'M0 '+(i*d)+'h'+5*d}/>)}
    <path className="pc-major" d={'M0 '+5*d+'V0H'+5*d}/>
   </pattern>
  </defs>
  <rect width="100%" height="100%" fill={'url(#'+id+')'}/>
  <line className="pc-axis" x1={x} x2={x} y2="100%"/>
  <line className="pc-axis" y1={y} y2={y} x2="100%"/>
  {blank&&<rect className="pc-unit" x={x} y={y} width={s} height={s}/>}
  {s>55&&blank&&<>
   <text x={x-8} y={y-8} textAnchor="end">0</text>
   <text x={x+s} y={y-8} textAnchor="middle">1</text>
   <text x={x-8} y={y+s+4} textAnchor="end">1</text>
  </>}
 </g>;
});

function vector(doc:PatternDocument,values:Values,axis:Axis):XY|undefined{
 const {ux,uy,vx,vy}=doc.array;
 try{
  return axis==='U'?[evaluateScalar(ux,values),evaluateScalar(uy,values)]:
   [evaluateScalar(vx,values),evaluateScalar(vy,values)];
 }catch{return undefined;}
}

function Arrow({axis,a,b,handle=false}:{axis:Axis;a:XY;b:XY;handle?:boolean}){
 const d=distance(a,b);
 if(!d)return null;
 const [x,y]=minus(b,a),angle=Math.atan2(y,x)*180/Math.PI;
 const shift=handle?(axis==='U'?-16:16):0;
 return <g className={'pc-arrow pc-'+axis} transform={'translate('+a+') rotate('+angle+') translate(0 '+shift+')'}>
  <path d={'M0 0H'+d} stroke="currentColor" strokeWidth={2} strokeDasharray="6 3"/>
  <path d={'M'+d+' 0l-10 -5 2 5 -2 5Z'} fill="currentColor"/>
  <g transform={'translate('+(d+11)+' 0) rotate('+(-angle)+')'} data-axis={handle?axis:undefined}>
   <circle r="9" fill="currentColor"/>
   <text textAnchor="middle" y="3.5">{axis}</text>
   {handle&&<title>拖动设置格矢 {axis}</title>}
  </g>
 </g>;
}

function Stroke({a,b}:{a:XY;b:XY}){
 return <>
  <line className="pc-hit" x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}/>
  <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}/>
 </>;
}

function vectorOrigin(doc:PatternDocument,coords:Coords):XY{
 return coords[doc.faces[0]?.points[0]??doc.points[0]?.id]??[0,0];
}

const Geometry=memo(function Geometry({doc,coords,mesh,values,size,view,selection,preview}:Picture & {
 size:XY;view:Viewport;selection:string[];preview?:PatternDocument;
}){
 const sketch=doc.source==='sketch';
 const xy=(p:XY)=>screen(view,p);
 const points:Coords={};
 const constrained=new Set(doc.constraints.flatMap(c=>c.points));
 const order=selection.filter(id=>coords[id]);
 if(sketch)for(const p of doc.points)if(coords[p.id])points[p.id]=xy(coords[p.id]);
 const free=new Set(doc.points.filter(p=>!fixed(p)).map(p=>p.id));
 const selected=new Set(selection);
 const canMoveSelection=selection.length>0&&relatedPoints(doc,selection).every(id=>free.has(id));
 function props(id:string,kind:string,vertices?:string[]){
  const active=selected.has(id);
  const movable=vertices?.length&&!preview&&(active?canMoveSelection:vertices.every(key=>free.has(key)));
  return {'data-id':id,className:'pc-'+kind+(active?' pc-selected':'')+(movable?' pc-movable':'')};
 }
 const origin=vectorOrigin(doc,coords);
 const previewPoints:Coords={...points};
 if(preview)for(const p of preview.points)if(!points[p.id]&&typeof p.x==='number'&&typeof p.y==='number'){
  previewPoints[p.id]=xy([p.x,p.y]);
 }
 return <>
  {mesh?.faces.map((f,i)=>{
   const id=mesh.faceIds[i],source=mesh.sourceIds[i];
   if(sketch&&id===source)return null;
   return <polygon key={id} {...props(id,sketch?'copy':'spiral')} data-source={source}
    points={list(f.map(index=>xy(mesh.vertices[index])))}/>;
  })}
  {sketch&&doc.faces.map(f=>f.points.every(id=>points[id])&&
   <polygon key={f.id} {...props(f.id,'face',f.points)} points={list(f.points.map(id=>points[id]))}/>)}
  {sketch&&doc.circles.map(c=>{
   const center=points[c.center],p=points[c.through];
   if(!center||!p)return null;
   const r=distance(center,p);
   return <g key={c.id} {...props(c.id,'circle',[c.center,c.through])} transform={'translate('+center+')'}>
    <circle r={r} className="pc-hit"/><circle r={r}/>
   </g>;
  })}
  {sketch&&doc.edges.map(e=>{
   const a=points[e.a],b=points[e.b];
   if(!a||!b)return null;
   const [start,end]=e.kind==='line'?extendLine(a,b,size):[a,b];
   return <g key={e.id} {...props(e.id,e.kind,[e.a,e.b])}><Stroke a={start} b={end}/></g>;
  })}
  {sketch&&doc.points.map((p,i)=>{
   const pos=points[p.id],index=order.indexOf(p.id);
   if(!pos)return null;
   return <g key={p.id} {...props(p.id,'point',[p.id])} transform={'translate('+pos+')'}>
    <title>{'P'+(i+1)+'  ('+coords[p.id].map(decimal).join(', ')+')'+(fixed(p)?' · 固定':'')}</title>
    <circle r={9} className="pc-hit"/>
    {constrained.has(p.id)&&<circle className="pc-constrained" r={7}/>}
    {fixed(p)?<rect x={-4} y={-4} width={8} height={8} rx={1}/>:<circle r={index>=0?5:3.5}/>}
    {index>=0&&<text x={8} y={doc.array.kind==='grid'?19:-9}>{order.length>1&&index<6?'ABCDEF'[index]+' · ':''}P{i+1}</text>}
   </g>;
  })}
  {sketch&&doc.array.kind==='grid'&&(['U','V'] as const).map(axis=>{
   const v=vector(doc,values,axis);
   return v&&<Arrow key={axis} axis={axis} a={xy(origin)} b={xy(plus(origin,v))} handle/>;
  })}
  {preview&&<g className="pc-preview" pointerEvents="none">
   {preview.faces.map(f=>f.points.every(id=>previewPoints[id])&&
    <polygon key={f.id} points={list(f.points.map(id=>previewPoints[id]))}/>)}
   {preview.points.map(p=>!points[p.id]&&previewPoints[p.id]&&
    <circle key={p.id} r={4} cx={previewPoints[p.id][0]} cy={previewPoints[p.id][1]}/>)}
  </g>}
 </>;
});

function Draft({draft,cursor,tool,view,size}:{draft:Site[];cursor?:Site;tool:Tool;view:Viewport;size:XY}){
 const points=draft.map(p=>screen(view,p.xy)),a=points[0],b=cursor&&screen(view,cursor.xy);
 const path=b?[...points,b]:points;
 return <g className="pc-draft" pointerEvents="none">
  {tool==='face'&&<polyline points={list(path)}/>}
  {a&&b&&(tool==='segment'||tool==='line')&&<polyline points={list(tool==='line'?extendLine(a,b,size):[a,b])}/>}
  {a&&b&&tool==='circle'&&<>
   <circle cx={a[0]} cy={a[1]} r={distance(a,b)}/>
   <polyline points={list([a,b])}/>
  </>}
  {a&&b&&(tool==='vectorU'||tool==='vectorV')&&<Arrow a={a} b={b} axis={tool==='vectorU'?'U':'V'}/>}
  {points.map(([x,y],i)=><circle className="pc-knot" key={i} cx={x} cy={y} r={!i&&tool==='face'?6:4}/>)}
  {b&&<circle className="pc-snap" cx={b[0]} cy={b[1]} r={cursor?.id||cursor===draft[0]?8:4}/>}
 </g>;
}

function boxSelection({doc,coords,mesh}:Picture,a:XY,b:XY){
 if(doc.source==='spiral')return mesh?.faceIds.filter((_,i)=>mesh.faces[i].every(j=>inBox(a,b,mesh.vertices[j])))??[];
 const hits=new Set(doc.points.filter(p=>coords[p.id]&&inBox(a,b,coords[p.id])).map(p=>p.id));
 for(const e of doc.edges)if(hits.has(e.a)&&hits.has(e.b))hits.add(e.id);
 for(const c of doc.circles)if(hits.has(c.center)&&hits.has(c.through)){
  const center=coords[c.center],r=distance(center,coords[c.through]);
  if(inBox(a,b,minus(center,[r,r]))&&inBox(a,b,plus(center,[r,r])))hits.add(c.id);
 }
 for(const face of doc.faces)if(face.points.every(p=>hits.has(p)))hits.add(face.id);
 if(!hits.size&&mesh)return mesh.faceIds.filter((_,i)=>mesh.faces[i].every(j=>inBox(a,b,mesh.vertices[j])));
 return [...hits];
}

export default function PatternCanvas(props:CanvasProps){
 const {doc,coords,mesh,values,commit,select,selection,tool,setTool,notice,fitToken,grid,snap,preview,onSolveMove,solving,design}=props;
 const canvas=useRef<SVGSVGElement>(null);
 const gesture=useRef<Gesture|undefined>(undefined);
 const manualView=useRef(false);
 const [draft,setDraft]=useState<Site[]>([]);
 const [moving,setMoving]=useState<Picture>();
 const [error,setError]=useState('');
 const [space,setSpace]=useState(false);
 const [size,setSize]=useState<XY>([0,0]);
 const [view,setView]=useState<Viewport>({origin:[0,0],scale:1});
 const [mouse,setMouse]=useState<XY>();
 const [box,setBox]=useState<[XY,XY]>();
 const [panning,setPanning]=useState(false);
 const [editing,setEditing]=useState<FieldGesture>();
 const draftChange=useRef(props.onDraftChange);
 useLayoutEffect(()=>{draftChange.current=props.onDraftChange;});
 useLayoutEffect(()=>{
  if(moving||gesture.current?.type==='move'||gesture.current?.type==='vector')draftChange.current?.(moving?.doc);
 },[moving]);
 useLayoutEffect(()=>()=>{resetGesture(true);},[]);

 function resetGesture(cancel=false){
  const active=gesture.current;
  gesture.current=undefined;
  if(active){
   if(active.type==='field'){
    if(cancel&&active.edit.previewed)active.edit.design.preview();
    setEditing(undefined);
   }
   if(active.type==='move'||active.type==='vector')draftChange.current?.();
   if(cancel&&active.type==='pan')setView(active.view);
   if(canvas.current?.hasPointerCapture(active.pointer))canvas.current.releasePointerCapture(active.pointer);
  }
  setMoving(undefined);setBox(undefined);setPanning(false);setError('');
 }

 useLayoutEffect(()=>{
  const svg=canvas.current!;
  const observer=new ResizeObserver(([{contentRect:r}])=>{
   if(r.width&&r.height)setSize([r.width,r.height]);
  });
  observer.observe(svg);
  function wheel(e:WheelEvent){
   e.preventDefault();
   if(gesture.current)return;
   const anchor=local(svg,e);
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?svg.clientHeight:1);
   if(delta)manualView.current=true;
   setView(old=>zoomAt(old,anchor,Math.exp(-Math.max(-400,Math.min(400,delta))*.0015)));
  }
  svg.addEventListener('wheel',wheel,{passive:false});
  return ()=>{observer.disconnect();svg.removeEventListener('wheel',wheel);};
 },[]);

 useLayoutEffect(()=>{
  resetGesture(true);setDraft([]);setMouse(undefined);
 },[design?.base??doc,!!design,design?.disabled,tool,preview]);
 useLayoutEffect(()=>{
  if(solving&&gesture.current?.type!=='pan')resetGesture(true);
 },[solving]);
 // A geometry edit must not recenter the camera while a contour is being built.
 useLayoutEffect(()=>{
  resetGesture(true);
  if(!size[0]||!size[1])return;
  manualView.current=false;
  const tips:XY[]=[];
  if(doc.source==='sketch'&&doc.array.kind==='grid'){
   for(const axis of ['U','V'] as const){
    const delta=vector(doc,values,axis);
    if(delta)tips.push(plus(vectorOrigin(doc,coords),delta));
   }
  }
  setView(fitPattern(size,doc,coords,mesh,tips));
 },[size,fitToken,doc.source]);
 // The outer radius of the recurrence changes with the number of arms.
 // Only follow that change while the user is still in fit-to-view mode.
 useLayoutEffect(()=>{
  if(doc.source==='spiral'&&mesh&&size[0]&&size[1]&&!manualView.current&&!gesture.current)
   setView(fitPattern(size,doc,coords,mesh));
 },[doc.source,mesh]);

 function finish(sites:Site[]){
  if(solving||!isDrawing(tool))return;
  if(tool==='vectorU'||tool==='vectorV'){
   commit(setVector(doc,tool==='vectorU'?'U':'V',sites[0].xy,sites[1].xy));
   setTool('select');
  }else{
   const next=drawPrimitive(doc,coords,tool,sites);
   if(next.doc!==doc)commit(next.doc);
   select([next.id]);
  }
  setDraft([]);
 }

 useEffect(()=>{
  const blur=()=>{setSpace(false);resetGesture(true);setMouse(undefined);};
  function key(e:KeyboardEvent){
   const svg=canvas.current;
   if(!svg||!svg.getClientRects().length||e.isComposing||e.defaultPrevented)return;
   if(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable=true],[role=dialog],dialog'))return;
   if((preview||solving)&&e.key==='Escape'&&!gesture.current)return;
   if(solving&&['Delete','Backspace','Enter'].includes(e.key))return;
   if(e.code==='Space'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    if(e.target!==svg&&e.target!==document.body&&!mouse)return;
    setSpace(true);
   }else if(e.key==='Escape'&&(gesture.current||draft.length||tool!=='select'||design?.targets.length||selection.length)){
    if(gesture.current)resetGesture(true);
    else if(draft.length)setDraft([]);
    else if(tool!=='select')setTool('select');
    else if(design)design.pick([]);
    else select([]);
   }else if((e.key==='Delete'||e.key==='Backspace')&&(draft.length||gesture.current)){
    if(gesture.current)resetGesture(true);
    else setDraft(draft.slice(0,-1));
   }else if(e.key==='Enter'&&tool==='face'&&draft.length>=3&&e.target===svg){
    try{finish(draft);}catch(err){notice(errorText(err));}
   }else if((e.key==='+'||e.key==='-'||e.key==='=')&&e.target===svg&&!gesture.current&&!e.ctrlKey&&!e.metaKey){
    manualView.current=true;
    setView(zoomAt(view,[size[0]/2,size[1]/2],e.key==='-'?.8:1.25));
   }else return;
   e.preventDefault();e.stopPropagation();
  }
  function release(e:KeyboardEvent){if(e.code==='Space')setSpace(false);}
  window.addEventListener('blur',blur);
  window.addEventListener('keydown',key,true);
  window.addEventListener('keyup',release,true);
  return ()=>{
   window.removeEventListener('blur',blur);
   window.removeEventListener('keydown',key,true);
   window.removeEventListener('keyup',release,true);
  };
 });

 function site(p:XY,exclude:string[]=[]):Site{
  const targets:Site[]=doc.points.flatMap(({id})=>coords[id]&&!exclude.includes(id)?[{id,xy:coords[id]}]:[]);
  if(tool==='face'&&draft.length)targets.unshift(draft[0]);
  if(!snap){
   if(isDrawing(tool))return snapSite(p,view.scale*2,targets,false);
   return {xy:p};
  }
  return snapSite(p,view.scale,targets,grid);
 }
 function down(e:PointerEvent<SVGSVGElement>){
  if(gesture.current||!e.isPrimary||e.button>(design?2:1))return;
  const svg=e.currentTarget,start=local(svg,e);
  const base={start,view,pointer:e.pointerId,extend:e.shiftKey||e.ctrlKey||e.metaKey};
  e.preventDefault();
  svg.focus({preventScroll:true});
  if(e.button!==0||space||tool==='pan'){
   gesture.current={...base,type:'pan'};setPanning(true);
  }else if(solving){
   return;
  }else if(preview){
   notice('请先确认或取消识别结果。');return;
  }else if(design){
   if(design.disabled)return;
   try{
    const edit=beginField(design,e.target as Element,view,size,start,base.extend);
    gesture.current={...base,type:'field',edit};
    setEditing(edit);
   }catch(err){notice(errorText(err));return;}
  }else if(isDrawing(tool)){
   if(doc.source!=='sketch'){notice('请切换到自绘来源后再绘制。');return;}
   gesture.current={...base,type:'draw'};
  }else{
   const target=e.target as Element,axis=target.closest('[data-axis]')?.getAttribute('data-axis') as Axis|null;
   let id=target.closest('[data-id]')?.getAttribute('data-id');
   if(axis){
    const delta=vector(doc,values,axis);
    if(!delta)return;
    const from=vectorOrigin(doc,coords);
    gesture.current={...base,type:'vector',axis,from,tip:plus(from,delta)};
   }else if(id){
    // Alt targets the first array instance exactly over its source.
    if(e.altKey&&mesh&&doc.source==='sketch'){
     const index=mesh.sourceIds.indexOf(id);
     if(index>=0)id=mesh.faceIds[index];
    }
    const ids=relatedPoints(doc,selection.includes(id)?selection:[id]);
    const where=world(view,start);
    const nearest=ids.map(key=>coords[key]).filter(Boolean).sort((a,b)=>distance(a,where)-distance(b,where))[0];
    const anchor=coords[id]??nearest??where;
    gesture.current={...base,type:'move',id,ids,anchor};
   }else gesture.current={...base,type:'box'};
  }
  svg.setPointerCapture(e.pointerId);
  setMouse(start);
 }

 function translated(g:Extract<Gesture,{type:'move'|'vector'}>,p:XY){
  const delta=minus(world(g.view,p),world(g.view,g.start));
  if(g.type==='vector'){
   const tip=site(plus(g.tip,delta)).xy;
   return {doc:setVector(doc,g.axis,g.from,tip),coords,values};
  }
  if(!g.ids.length)throw Error('关联实例由来源驱动，请移动源面或解除关联。');
  const anchor=site(plus(g.anchor,delta),g.ids).xy;
  const moved=movePoints(doc,g.ids,minus(anchor,g.anchor),coords);
  if(onSolveMove){
   // Keep the solved positions of untouched points on screen. The document
   // passed to the worker still contains their original numeric/formula inputs.
   const next={...coords},ids=new Set(g.ids);
   for(const p of moved.points)if(ids.has(p.id))next[p.id]=[Number(p.x),Number(p.y)];
   return {doc:moved,coords:next,values};
  }
  const solution=solveSketch(moved,g.ids);
  return {doc:applySolution(moved,solution),coords:solution.coords,values:solution.values};
 }

 function move(e:PointerEvent<SVGSVGElement>){
  const g=gesture.current,p=local(e.currentTarget,e);
  if(!e.isPrimary||g&&g.pointer!==e.pointerId)return;
  setMouse(p);
  if(!g)return;
  if(g.type==='pan'){
   setView({...g.view,origin:plus(g.view.origin,minus(p,g.start))});
  }else if(g.type==='field'){
   try{updateField(g.edit,p,false);}
   catch(err){resetGesture(true);notice(errorText(err));}
  }else if(g.type==='box'){
   setBox([g.start,p]);
  }else if(g.type==='move'||g.type==='vector'){
   if(distance(g.start,p)<3){setMoving(undefined);setError('');return;}
   try{
    const frame=translated(g,p);
    if(g.type==='move'&&onSolveMove){
     setMoving(frame);setError('');return;
    }
    try{
     const mesh=arrayMesh(frame.doc,frame.coords,v=>evaluateScalar(v,frame.values));
     setMoving({...frame,mesh});setError('');
    }catch(err){setMoving(frame);setError(errorText(err));}
   }catch(err){setMoving(undefined);setError(errorText(err));}
  }
 }
 function up(e:PointerEvent<SVGSVGElement>){
  const g=gesture.current;
  if(!g||g.pointer!==e.pointerId)return;
  const p=local(e.currentTarget,e),dragged=distance(g.start,p)>=3;
  if(g.type==='field'){
   try{updateField(g.edit,p,true);resetGesture();}
   catch(err){resetGesture(true);notice(errorText(err));}
   return;
  }
  resetGesture();
  if(g.type==='pan'){
   if(dragged)manualView.current=true;
   return;
  }
  if(solving)return;
  try{
   if(g.type==='box'){
    const hits=dragged?boxSelection(props,world(view,g.start),world(view,p)):[];
    select(selectedIds(selection,hits,g.extend));
   }else if(g.type==='move'||g.type==='vector'){
    if(dragged){
     const result=translated(g,p);
     if(g.type==='move'&&onSolveMove)onSolveMove(result.doc,g.ids);
     else commit(result.doc);
     if(g.type==='move'&&!selection.includes(g.id))select([g.id]);
    }else if(g.type==='move')select(selectedIds(selection,[g.id],g.extend));
   }else{
    const end=site(world(view,p));
    if(tool==='point')finish([end]);
    else if(tool==='face'){
     if(draft.length&&distance(end.xy,draft[0].xy)===0)finish(draft);
     else if(draft.some(s=>!distance(s.xy,end.xy)))notice('闭合多边形请点击起点。');
     else setDraft([...draft,end]);
    }else if(draft.length)finish([...draft,end]);
    else if(dragged)finish([site(world(view,g.start)),end]);
    else setDraft([end]);
   }
  }catch(err){notice(errorText(err));}
 }

 const drawing=!design&&isDrawing(tool)&&doc.source==='sketch'&&!solving&&!preview&&!panning&&!space;
 const cursor=mouse&&(drawing?site(world(view,mouse)):{xy:world(view,mouse)});
 const hint=tool==='face'?(draft.length>=3?'点击起点或按 Enter 闭合':'依次点击顶点') :
  tool==='circle'?(draft.length?'选择圆周点':'选择圆心'):
  tool==='point'?'点击放置点':draft.length?'选择终点':'选择起点';
 const frame=moving??props;
 return <div className="pattern-canvas">
  <svg ref={canvas} data-pattern-canvas="" data-origin-x={view.origin[0]} data-origin-y={view.origin[1]}
   data-scale={view.scale} data-tool={tool} data-pan={panning?'active':space||tool==='pan'?'ready':undefined}
   aria-label="镶嵌母网画布" aria-busy={!!solving||design?.disabled} tabIndex={0}
   onPointerDown={down} onPointerMove={move} onPointerUp={up}
   onBlur={()=>{resetGesture(true);setSpace(false);}}
   onPointerLeave={()=>{if(!gesture.current)setMouse(undefined);}}
   onLostPointerCapture={e=>{if(gesture.current?.pointer===e.pointerId)resetGesture(true);}}
   onPointerCancel={e=>{if(gesture.current?.pointer===e.pointerId)resetGesture(true);}}
   onContextMenu={e=>{e.preventDefault();if(!design||gesture.current?.type!=='pan')resetGesture(true);setDraft([]);}}>
   {grid&&<Grid view={view} blank={doc.source==='sketch'&&!doc.points.length}/>}
   {design?<PatternFieldOverlay design={design} size={size} view={view} editing={editing}/>:
    <Geometry doc={frame.doc} coords={frame.coords} values={frame.values} mesh={frame.mesh}
     size={size} view={view} selection={selection} preview={preview}/>}
   {drawing&&<Draft draft={draft} cursor={cursor} tool={tool} view={view} size={size}/>}
   {box&&<rect className="pc-box" x={Math.min(box[0][0],box[1][0])} y={Math.min(box[0][1],box[1][1])}
    width={Math.abs(box[0][0]-box[1][0])} height={Math.abs(box[0][1]-box[1][1])}/>}
  </svg>
  {mouse&&moving&&onSolveMove&&gesture.current?.type==='move'&&
   <span className="pc-solve-hint" style={{
    left:Math.max(4,Math.min(size[0]-126,mouse[0]+14)),
    top:mouse[1]>58?mouse[1]-54:mouse[1]+27,
   }}>松开后联立求解</span>}
  <div className="pc-readout">
   {error?<span className="pc-error">{error}</span>:
    preview?<span>识别预览 · {preview.faces.length} 面</span>:
    drawing?<span>{hint}</span>:grid&&!design?<span>网格 {decimal(gridPitch(view.scale))}</span>:null}
   {cursor&&<span className="pc-position">{cursor.xy.map(decimal).join(' , ')}</span>}
  </div>
 </div>;
}
