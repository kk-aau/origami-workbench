import {useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {readCanvasZoom,wheelZoomFactor} from '../../app/canvasZoom';
import {zoomGeometryView,type GeometryView} from '../../app/geometryEditor';
import {treeShape22} from '../../app/explori/render';
import type {Edge22,Node22,Point22,Sketch22} from '../../app/explori/protocol';
import {grow22,length22,minimum22,move22,prune22,resize22,split22} from '../../app/explori/sketch';
import {captureGesture} from '../../ui/gestures';
import './Sketch.css';

interface Props {
 value:Sketch22;
 onChange:(next:Sketch22)=>void;
 disabled:boolean;
 active:boolean;
 onIssue:(message:string)=>void;
}
type Size={width:number;height:number};
type Pick22=number|Edge22|undefined;
type Press={
 id:number;start:Point22;point:Point22;view:GeometryView;release:()=>void;
 node?:Node22;parent?:number;dragged:boolean;
 pinch?:{id:number;point:Point22;center:Point22;distance:number};
};
const arrows:Record<string,Point22>={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0]};
const midpoint=([x,y]:Point22,[u,v]:Point22):Point22=>[(x+u)/2,(y+v)/2];
const distance=([x,y]:Point22,[u,v]:Point22)=>Math.hypot(x-u,y-v);
const display=(n:number)=>String(Number(n.toPrecision(4)));
function fit({bounds:{x,y,w,h}}:ReturnType<typeof treeShape22>,{width,height}:Size):GeometryView{
 return {center:[x,y],span:Math.max(w/width*height,h)*1.32||height};
}
function screenPoint(e:{clientX:number;clientY:number},svg:SVGSVGElement):Point22{
 const rect=svg.getBoundingClientRect();
 return [e.clientX-rect.left,e.clientY-rect.top];
}
function source([x,y]:Point22,v:GeometryView,s:Size):Point22{
 const ratio=v.span/s.height;
 return [v.center[0]+(x-s.width/2)*ratio,v.center[1]+(y-s.height/2)*ratio];
}
function pan(view:GeometryView,from:Point22,to:Point22,height:number):GeometryView{
 const ratio=view.span/height;
 return {span:view.span,center:[view.center[0]+(from[0]-to[0])*ratio,view.center[1]+(from[1]-to[1])*ratio]};
}

export default function Sketch({value,onChange,disabled,active,onIssue}:Props){
 const svg=useRef<SVGSVGElement>(null),input=useRef<HTMLInputElement>(null);
 const press=useRef<Press|null>(null);
 const [size,setSize]=useState<Size>({width:640,height:400});
 const [camera,setCamera]=useState<GeometryView>();
 const [picked,pick]=useState<Pick22>(()=>value.nodes.length===1?value.nodes[0].id:undefined);
 const [preview,setPreview]=useState<Node22>();
 const [sameRoot,setSameRoot]=useState(false);
 const [draft,setDraft]=useState<string>();
 const ownEdit=useRef<Sketch22['nodes']|null>(null);
 const locked=disabled||!active;
 const shape=useMemo(()=>treeShape22(value),[value]);
 const view=camera??fit(shape,size),scale=size.height/view.span;
 const points=new Map(shape.nodes.map(n=>[n.id,preview?.id===n.id?{...n,...preview}:n]));
 const node=typeof picked==='number'?points.get(picked):undefined;
 const connected=node?value.edges.filter(e=>e.u===node.id||e.v===node.id):[];
 const leaf=connected.length===1;
 const edge=typeof picked==='object'?value.edges.find(e=>e.u===picked.u&&e.v===picked.v):undefined;
 const length=edge?length22(points.get(edge.u)!,points.get(edge.v)!):undefined;
 const screen=({x,y}:Node22):Point22=>[size.width/2+(x-view.center[0])*scale,size.height/2+(y-view.center[1])*scale];
 function cancel(){
  const d=press.current;
  if(!d)return;
  press.current=null;
  d.release();
  for(const id of [d.id,d.pinch?.id]){
   if(id!==undefined&&svg.current?.hasPointerCapture(id))svg.current.releasePointerCapture(id);
  }
  setPreview(undefined);
 }
 useLayoutEffect(()=>{
  const observer=new ResizeObserver(([{contentRect:{width,height}}])=>{
   if(width>0&&height>0)setSize({width,height});
  });
  observer.observe(svg.current!);
  return ()=>observer.disconnect();
 },[]);
 useLayoutEffect(()=>{
  setDraft(undefined);
  if(ownEdit.current!==value.nodes){
   setCamera(undefined);
   pick(value.nodes.length===1?value.nodes[0].id:undefined);
  }
  ownEdit.current=null;
 },[value.nodes]);
 useLayoutEffect(()=>{
  if(locked)setDraft(undefined);
  return cancel;
 },[value,locked,size]);
 useLayoutEffect(()=>{
  if(!active)return;
  const el=svg.current!,settings=readCanvasZoom();
  function wheel(e:WheelEvent){
   e.preventDefault();
   if(press.current)return;
   const point=screenPoint(e,el),factor=wheelZoomFactor(e.deltaY,e.deltaMode,settings);
   setCamera(c=>{
    const base=c??fit(shape,size);
    return zoomGeometryView(base,factor,source(point,base,size));
   });
  }
  el.addEventListener('wheel',wheel,{passive:false});
  return ()=>el.removeEventListener('wheel',wheel);
 },[active,size,shape]);

 function edit(update:()=>Sketch22,selection:Pick22=picked){
  if(locked)return;
  try{
   const next=update();
   if(next===value)return;
   ownEdit.current=next.nodes;
   setCamera(view);
   pick(selection);
   onChange(next);
  }catch(err){onIssue(err instanceof Error?err.message:String(err));}
 }
 function remove(){
  if(!node)return;
  const e=connected[0];
  edit(()=>prune22(value,node.id),e?.u===node.id?e.v:e?.u);
 }
 function split(){
  if(edge)edit(()=>split22(value,edge),value.nextId);
 }
 function nudge([dx,dy]:Point22,step=1){
  if(node)edit(()=>move22(value,node.id,[node.x+dx*step,node.y+dy*step]));
 }
 function key(e:KeyboardEvent<SVGSVGElement>){
  if(locked||press.current||e.nativeEvent.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=e.key;
  if(k==='Escape')pick(undefined);
  else if(k==='Delete'||k==='Backspace')remove();
  else if(k.toLowerCase()==='s')split();
  else if(k==='Enter'&&edge)input.current?.select();
  else if(k==='0'||k==='Home')setCamera(undefined);
  else if(k==='-'||k==='+'||k==='=')setCamera(zoomGeometryView(view,k==='-'?1.25:.8));
  else if(arrows[k])nudge(arrows[k],e.shiftKey?10:1);
  else if(k==='['||k===']'){
   const items=[...value.nodes.map(n=>n.id),...value.edges],i=items.indexOf(node?.id??edge!);
   pick(items[i<0?0:(i+(k==='['?-1:1)+items.length)%items.length]);
  }else return;
  e.preventDefault();
  e.stopPropagation();
 }
 function down(e:PointerEvent<SVGSVGElement>){
  if(locked||(e.button!==0&&e.button!==1))return;
  const el=e.currentTarget,point=screenPoint(e,el),d=press.current;
  e.preventDefault();
  el.focus({preventScroll:true});
  if(d){
   if(e.pointerType!=='touch'||d.pinch||d.id===e.pointerId)return;
   el.setPointerCapture(e.pointerId);
   d.pinch={id:e.pointerId,point,center:midpoint(d.point,point),distance:distance(d.point,point)};
   d.view=view;
   setPreview(undefined);
   return;
  }
  const panOnly=e.button===1||e.altKey;
  const target=panOnly?null:(e.target as Element).closest<SVGElement>('[data-node],[data-edge]');
  const hit=target?.dataset.node!==undefined?points.get(Number(target.dataset.node)):undefined;
  if(hit)pick(hit.id);
  else if(target)pick(value.edges[Number(target.dataset.edge)]);
  press.current={
   id:e.pointerId,start:point,point,view,node:hit,dragged:false,
   parent:!target&&!panOnly?node?.id:undefined,
   release:captureGesture(e,hit?'move':'pan',cancel),
  };
 }
 function track(e:PointerEvent<SVGSVGElement>){
  const d=press.current;
  if(!d)return;
  const point=screenPoint(e,e.currentTarget);
  if(d.id===e.pointerId)d.point=point;
  else if(d.pinch?.id===e.pointerId)d.pinch.point=point;
  else return;
  if(d.pinch){
   const {center,distance:start,point:other}=d.pinch,span=distance(d.point,other);
   const next=zoomGeometryView(d.view,start/span,source(center,d.view,size));
   setCamera(pan(next,center,midpoint(d.point,other),size.height));
   return;
  }
  if(!d.dragged&&distance(d.start,point)<4)return;
  d.dragged=true;
  if(!d.node){
   setCamera(pan(d.view,d.start,point,size.height));
   return;
  }
  const ratio=d.view.span/size.height;
  const moved={id:d.node.id,x:d.node.x+(point[0]-d.start[0])*ratio,y:d.node.y+(point[1]-d.start[1])*ratio};
  setPreview(moved);
  return moved;
 }
 function up(e:PointerEvent<SVGSVGElement>){
  const d=press.current;
  if(!d||(e.pointerId!==d.id&&e.pointerId!==d.pinch?.id))return;
  const moved=track(e);
  cancel();
  if(d.pinch)return;
  if(moved)edit(()=>move22(value,moved.id,[moved.x,moved.y]));
  else if(!d.dragged&&d.parent!==undefined){
   const parent=d.parent;
   edit(()=>grow22(value,parent,source(d.start,d.view,size)),sameRoot||e.shiftKey?parent:value.nextId);
  }
 }
 function interrupted(e:PointerEvent<SVGSVGElement>){
  const d=press.current;
  if(d&&(e.pointerId===d.id||e.pointerId===d.pinch?.id))cancel();
 }
 const hints=['松开确认移动，Esc 取消','修改枝长或从中点分枝','点空白处从同一节点加枝',
  '点空白处加枝，按住 Shift 从同一点连画','选点加枝，拖点改长度，选枝输入长度'];
 const hint=preview?0:edge?1:node?(sameRoot?2:3):4;
 return <div className="ex-sketch">
  <div className="ex-sketch-tools">
   <button type="button" disabled={locked} aria-pressed={sameRoot} title="添加后仍选中原节点（Shift）" onClick={()=>setSameRoot(!sameRoot)}>同根连画</button>
   <button type="button" disabled={locked||!leaf} onClick={remove} title="删除选中的叶节点（Delete）">删叶</button>
   <button type="button" disabled={locked||!edge} onClick={split} title="在树枝中点插入节点（S）">平分枝</button>
   <label title="选中树枝后输入长度，回车确认，Esc 取消">枝长
    <input ref={input} aria-label="枝长" type="number" step="any" min={minimum22} placeholder="选枝"
     disabled={locked||!edge} value={draft??(length===undefined?'':String(Number(length.toPrecision(8))))}
     onChange={e=>setDraft(e.target.value)}
     onBlur={()=>{
      if(edge&&draft!==undefined)edit(()=>resize22(value,edge,Number(draft)));
      setDraft(undefined);
     }}
     onKeyDown={e=>{
      if(e.nativeEvent.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setDraft(undefined);}
      if(e.key==='Enter'){e.preventDefault();svg.current?.focus();}
     }}/>
   </label>
   <div className="ex-sketch-nudge">
    {Object.entries(arrows).map(([k,delta],i)=><button type="button" key={k} disabled={locked||!node}
     aria-label={'节点向'+'左上下右'[i]+'微调'} title={'方向键微调，Shift 加速'} onClick={()=>nudge(delta)}>{'←↑↓→'[i]}</button>)}
   </div>
  </div>
  <svg ref={svg} role="application" tabIndex={0} aria-label="树形图编辑器" aria-disabled={locked}
   data-growing={!!node&&!locked} onPointerDown={down} onPointerMove={track} onPointerUp={up}
   onPointerCancel={interrupted} onLostPointerCapture={interrupted} onKeyDown={key} onAuxClick={e=>e.preventDefault()}>
   {value.edges.map((e,i)=>{
    const a=points.get(e.u)!,b=points.get(e.v)!;
    const x=screen(a),y=screen(b),[cx,cy]=midpoint(x,y),len=length22(a,b);
    const selected=e===edge,related=preview&&(e.u===preview.id||e.v===preview.id);
    return <g key={e.u+'-'+e.v} data-edge={i} data-selected={selected}>
     <title>节点 {e.u} 到 {e.v}，枝长 {display(len)}</title>
     <line x1={x[0]} y1={x[1]} x2={y[0]} y2={y[1]}/>
     <line className="ex-hit" x1={x[0]} y1={x[1]} x2={y[0]} y2={y[1]}/>
     {(selected||related||distance(x,y)>38)&&<text x={cx} y={cy} dy=".34em">{display(len)}</text>}
    </g>;
   })}
   {Array.from(points.values(),n=>{
    const [cx,cy]=screen(n),selected=n.id===node?.id;
    return <g key={n.id} data-node={n.id} data-selected={selected} data-leaf={n.degree===1}>
     <title>节点 {n.id}，拖动调整位置</title>
     {selected&&<circle className="ex-halo" cx={cx} cy={cy} r="13"/>}
     <circle cx={cx} cy={cy} r={selected?8:6}/>
     <circle className="ex-hit" cx={cx} cy={cy} r="13"/>
    </g>;
   })}
  </svg>
  <div className="ex-sketch-status">
   <span title="拖动空白处平移，滚轮或双指缩放。[ ] 切换节点和树枝，方向键微调，Esc 取消。">
    {hints.map((text,i)=><span key={i} aria-hidden={i!==hint}>{text}</span>)}
   </span>
   <div>
    <button type="button" aria-label="缩小树形图" onClick={()=>setCamera(zoomGeometryView(view,1.25))}>−</button>
    <button type="button" title="适配全部节点（Home）" onClick={()=>setCamera(undefined)}>适配</button>
    <button type="button" aria-label="放大树形图" onClick={()=>setCamera(zoomGeometryView(view,.8))}>＋</button>
   </div>
  </div>
 </div>;
}
