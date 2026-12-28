import {memo,useMemo} from 'react';
import {bandEdges,designKind,readEdgeWidth,readFaceRule,setCrossing,setEdgeWidth,setFaceRules,topology} from '../../app/pattern/fieldCommands';
import type {DesignControlsProps as Design,DesignTarget as Target} from '../../app/pattern/fieldTypes';
import {evaluateScalar} from '../../app/pattern/expressions';
import type {Mesh,XY} from '../../app/pattern/model';
import {distance,minus,plus,screen,type Viewport} from '../../app/pattern/viewport';

type Handle='angle'|'scale'|'width';
type Gauge={
 type:'face';anchor:XY;center:XY;radius:number;angle:number;scale:number;radial:boolean;solved:boolean;
}|{
 type:'edge';center:XY;normal:XY;pitch:number;width:number;solved:boolean;
};
export type FieldGesture={
 design:Design;start:XY;extend:boolean;target?:Target;handle?:Handle;grip:boolean;gauge?:Gauge;previewed?:boolean;
};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const mul=([x,y]:XY,s:number):XY=>[x*s,y*s];
const edgeId=({a,b}:{a:number;b:number})=>a<b?a+'-'+b:b+'-'+a;
const key=(t:Target)=>t.type==='edge'?edgeId(t):t.type+t.index;
const deg=Math.PI/180;
const number=(n:number)=>Number(n.toFixed(4));

function isKite({doc,info,values,mesh}:Design,i:number){
 const actual=info?.actualFaces?.[i];
 if(actual!==undefined)return actual!==null;
 // The intact spiral and its verified detach share ordered incidences.
 const spec=doc.source==='spiral'?doc.spiral:doc.detachedSpiral;
 if(!spec||spec.subdivide||mesh.faces[i]?.length!==4)return false;
 const arms=evaluateScalar(spec.arms,values),layers=evaluateScalar(spec.layers,values);
 return i>=arms&&i<arms*(layers-1);
}

function gridPitch(mesh:Mesh,edges:ReturnType<typeof topology>['edges']){
 let gap=Infinity;
 for(const {a,b} of edges.values())gap=Math.min(gap,distance(mesh.vertices[a],mesh.vertices[b]));
 return gap;
}

function controls(d:Design,t:Target|undefined,view:Viewport,size:XY):Gauge|undefined{
 const {doc,mesh,values,info}=d,kind=designKind(doc);
 const at=(i:number)=>screen(view,mesh.vertices[i]);
 if(t?.type==='face'&&kind!=='grid'&&mesh.faces[t.index]){
  const radial=kind==='radial';
  if(radial&&!isKite(d,t.index))return;
  const ring=mesh.faces[t.index].map(at),anchor=mul(ring.reduce(plus),1/ring.length);
  const radius=clamp(Math.min(...ring.map(p=>distance(anchor,p)))*.68,34,58);
  // Only shift the controls. A leader still identifies the real projected face.
  const margin=radius+14;
  const center:XY=[clamp(anchor[0],margin,size[0]-margin),clamp(anchor[1],margin,size[1]-58)];
  const actual=info?.actualFaces?.[t.index],rule=radial?{}:readFaceRule(doc,mesh,t.index);
  const angle=actual?.angle??evaluateScalar(rule.angle??doc.fold.angle,values);
  const scale=actual?.scale??evaluateScalar(rule.scale??doc.fold.scale,values);
  return {type:'face',anchor,center,radius,angle:radial?Math.abs(angle):angle,scale,radial,solved:!!actual};
 }
 if(t?.type!=='edge'||kind==='radial')return;
 const graph=topology(mesh);
 const edge=graph.edges.get(Math.min(t.a,t.b)+'/'+Math.max(t.a,t.b));
 if(!edge||kind==='local'&&edge.faces.length!==2)return;
 const actual=info?.actualEdges?.find(e=>edgeId(e)===edgeId(t));
 const raw=actual?.width??readEdgeWidth(doc,mesh,t.a,t.b)??(kind==='grid'?doc.fold.width:undefined);
 if(raw===undefined)return;
 const width=evaluateScalar(raw,values);
 const a=at(t.a),b=at(t.b),center=mul(plus(a,b),.5),[x,y]=minus(b,a);
 const pitch=kind==='grid'?gridPitch(mesh,graph.edges)*view.scale:distance(a,b);
 if(!pitch)return;
 let normal=mul([-y,x],1/distance(a,b));
 if((Math.abs(x)>Math.abs(y)?normal[1]:normal[0])<0)normal=mul(normal,-1);
 // Make a boundary handle accessible even on a very narrow viewport.
 if(plus(center,mul(normal,reach(pitch,width))).some((v,i)=>v<14||v>size[i]-14))normal=mul(normal,-1);
 return {type:'edge',center,normal,pitch,width,solved:!!actual};
}
const reach=(pitch:number,width:number)=>clamp(14+Math.max(56,pitch/2)*width,16,88);

function hit(element:Element):Target|undefined{
 const data=element.closest<SVGElement>('[data-field-face],[data-field-edge],[data-field-vertex]')?.dataset;
 if(data?.fieldFace!==undefined)return {type:'face',index:Number(data.fieldFace)};
 if(data?.fieldVertex!==undefined)return {type:'vertex',index:Number(data.fieldVertex)};
 if(data?.fieldEdge){
  const [a,b]=data.fieldEdge.split('-').map(Number);
  return {type:'edge',a,b};
 }
}

export function beginField(design:Design,element:Element,view:Viewport,size:XY,start:XY,extend:boolean):FieldGesture{
 const grip=element.closest<SVGElement>('[data-field-handle]')?.dataset.fieldHandle as Handle|undefined;
 const target=grip?design.targets.at(-1):hit(element);
 let gauge:Gauge|undefined;
 if(grip||target?.type==='edge'&&!extend){
  try{gauge=controls(design,target,view,size);}
  catch(e){if(grip)throw e;} // An invalid width can still be selected and repaired.
 }
 const handle=grip??(gauge?.type==='edge'?'width':undefined);
 return {design,start,extend,target,handle,gauge,grip:!!grip};
}

function select({design:d,target,extend}:FieldGesture){
 const {doc,mesh,targets}=d;
 if(!target){if(!extend)d.pick([]);return;}
 const selected=targets.some(t=>key(t)===key(target));
 if(extend){
  d.pick(selected?targets.filter(t=>key(t)!==key(target)):[...targets.filter(t=>t.type===target.type),target]);
 }else if(selected&&targets.length===1&&target.type==='vertex'&&designKind(doc)==='grid'){
  const over=d.info?.crossings?.find(c=>c.vertex===target.index)?.over;
  if(!over){d.notice('穿压尚未求出，可在属性中指定在上的织带。');return;}
  d.commit(setCrossing(doc,mesh,target.index,over==='vertical'?'horizontal':'vertical'));
 }else d.pick([target]);
}

function valueAt(g:Gauge,handle:Handle,start:XY,p:XY){
 const [dx,dy]=minus(p,start);
 if(g.type==='edge'){
  const [x,y]=g.normal;
  return g.width+(dx*x+dy*y)/Math.max(56,g.pitch/2);
 }
 if(handle==='scale')return g.scale+dx*(g.radial?.25:.75)/(2*g.radius);
 const angle=([x,y]:XY)=>Math.atan2(x-g.center[0],g.center[1]-y);
 const delta=angle(p)-angle(start);
 return g.angle+Math.atan2(Math.sin(delta),Math.cos(delta))/deg*(g.radial?.15:1);
}

function requireNumeric({base,mesh}:Design,group:Target[],handle:Handle){
 const kind=designKind(base);
 let bound=false;
 if(handle==='width'){
  bound=group.some(t=>t.type==='edge'&&typeof readEdgeWidth(base,mesh,t.a,t.b)==='string');
 }else if(kind==='radial'){
  bound=typeof base.fold[handle]==='string';
 }else{
  bound=group.some(t=>t.type==='face'&&typeof readFaceRule(base,mesh,t.index)[handle]==='string');
 }
 if(bound)throw Error('请先解除「'+labels[handle]+'」的公式关联，再拖动手柄。');
}

// Every pointer sample starts at the solved snapshot, never at the last preview.
// Patch just one field: the solver remains free to choose all unpinned values.
export function updateField(edit:FieldGesture,p:XY,finish:boolean){
 const {design:d,target,handle,gauge,start}=edit;
 const {base:doc,mesh,targets}=d,kind=designKind(doc),radial=kind==='radial';
 const dragged=distance(start,p)>=3;
 if(!dragged||!target||!handle||!gauge){
  if(edit.previewed){edit.previewed=false;d.preview();}
  if(finish&&!dragged&&!edit.grip)select(edit);
  return;
 }
 const v=valueAt(gauge,handle,start,p);
 const value=number(handle==='angle'?radial?clamp(v,60,78):clamp(v,-80,80):
  handle==='scale'?radial?clamp(v,.4,.65):clamp(v,.1,.85):
  kind==='grid'?clamp(v,.0501,.9):clamp(v,.0001,10));
 const initial=gauge.type==='edge'?gauge.width:handle==='angle'?gauge.angle:gauge.scale;
 if(value===number(initial)){
  if(edit.previewed){edit.previewed=false;d.preview();}
  return;
 }
 const group=targets.some(t=>key(t)===key(target))?targets:[target];
 if(!edit.previewed)requireNumeric(d,group,handle);
 let next=doc;
 if(handle==='width'&&target.type==='edge'){
  for(const t of group)if(t.type==='edge')next=setEdgeWidth(next,mesh,t.a,t.b,value);
  if(finish&&group!==targets)d.pick(group);
 }else if(radial){
  next={...doc,fold:{...doc.fold,[handle]:value}};
 }else{
  const faces=group.flatMap(t=>t.type==='face'?[t.index]:[]);
  next=setFaceRules(doc,mesh,faces,{[handle]:value});
 }
 if(finish)d.commit(next);
 else {edit.previewed=true;d.preview(next);}
}

const labels={angle:'角度',scale:'缩放',width:'带宽'};
function Grip({type,p,value,active,rotation=0}:{type:Handle;p:XY;value:number;active?:Handle;rotation?:number}){
 const label=labels[type]+' '+number(value)+(type==='angle'?'°':'');
 return <g className="pf-grip" transform={'translate('+p+') rotate('+rotation+')'} data-field-handle={type}
  data-value={value} data-active={type===active} aria-label={label}>
  <title>{'拖动调整'+label}</title>
  <circle r={13} fill="transparent"/>
  <circle r={10} className="pf-button"/>
  <path d={type==='angle'?'M4 -2a4.5 4.5 0 1 0 0 4M4 -5v4H0':'M-5 0H5M-2 -3l-3 3 3 3M2 -3l3 3 -3 3'}/>
 </g>;
}

function Handles({g,size,active}:{g:Gauge;size:XY;active?:Handle}){
 const {center:[x,y]}=g;
 const label=g.type==='edge'?'带宽 '+number(g.width):number(g.angle)+'°  ×'+number(g.scale);
 const text=(g.solved?'实际 ':'设定 ')+label;
 const margin=Math.min(80,size[0]/2);
 const tx=clamp(x,margin,size[0]-margin);
 const r=g.type==='face'?g.radius:reach(g.pitch,g.width);
 const below=g.type==='face'||g.normal[1]<0;
 const ty=clamp(below?y+45:y-35,16,size[1]-13);
 const readout=<text className="pf-reading" x={tx} y={ty} textAnchor="middle">{text}</text>;
 if(g.type==='edge'){
  const [a,b]=plus(g.center,mul(g.normal,r)),p:XY=[clamp(a,13,size[0]-13),clamp(b,13,size[1]-13)];
  return <g className="pf-controls" pointerEvents="none">
   <path d={'M'+g.center+'L'+p}/>
   <Grip type="width" p={p} value={g.width} active={active} rotation={Math.atan2(g.normal[1],g.normal[0])/deg}/>
   {readout}
  </g>;
 }
 const theta=deg*clamp(g.radial?(g.angle-69)/.15:g.angle,-80,80);
 const pos=clamp((g.scale-(g.radial?.4:.1))/(g.radial?.25:.75),0,1);
 const turn:XY=[x+r*Math.sin(theta),y-r*Math.cos(theta)],scale:XY=[x+r*(2*pos-1),y+21];
 return <g className="pf-controls" pointerEvents="none">
  <path d={'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 0 1 '+2*r+' 0M'+g.center+'L'+turn+'M'+(x-r)+' '+(y+21)+'h'+2*r}/>
  <path d={'M'+g.anchor+'L'+g.center}/>
  <circle className="pf-pivot" cx={g.anchor[0]} cy={g.anchor[1]} r="3"/>
  <Grip type="angle" p={turn} value={g.angle} active={active}/>
  <Grip type="scale" p={scale} value={g.scale} active={active}/>
  {readout}
 </g>;
}

type Props={design:Design;size:XY;view:Viewport;editing?:FieldGesture};
const PatternFieldOverlay=memo(function PatternFieldOverlay({design:d,size,view,editing}:Props){
 const {mesh,doc,info}=d,kind=designKind(doc);
 const {edges,neighbors,interior}=useMemo(()=>topology(mesh),[mesh]);
 const points=useMemo(()=>mesh.vertices.map(p=>screen(view,p)),[mesh,view]);
 const selected=new Set(d.targets.map(key));
 const focus=editing?.handle?editing.target:d.targets.at(-1);
 let gauge:Gauge|undefined;
 try{
  gauge=controls(d,focus,view,size);
  if(gauge?.type==='edge'&&editing?.gauge?.type==='edge')gauge.normal=editing.gauge.normal;
 }catch{/* An invalid expression stays editable in the inspector. */}
 const linked=new Set<string>();
 const widths=new Map(info?.actualEdges?.map(e=>[edgeId(e),e.width]));
 const over=new Map(info?.crossings?.map(c=>[c.vertex,c.over]));
 if(focus?.type==='edge'&&gauge?.type==='edge'){
  const band=kind==='grid'?bandEdges(mesh,focus.a,focus.b):[focus];
  for(const e of band){linked.add(edgeId(e));widths.set(edgeId(e),gauge.width);}
 }
 const pitch=kind==='grid'?gridPitch(mesh,edges)*view.scale:0;
 return <g className="pf-field" data-field-kind={kind} data-drag={editing?.handle}>
  {mesh.faces.map((ring,i)=>{
   const kite=kind==='radial'&&isKite(d,i),active=selected.has('face'+i);
   return <polygon key={i} data-field-face={i} data-selected={active}
    data-linked={kite&&gauge?.type==='face'} data-cap={kind==='radial'&&!kite}
    points={ring.map(v=>points[v]).join(' ')}>
    <title>{'母面 '+(i+1)+(kite?' · 风筝组':kind==='radial'?' · 边界或收口':'')}</title>
   </polygon>;
  })}
  {[...edges.values()].map(e=>{
   const id=edgeId(e),active=selected.has(id),axis=linked.has(id);
   const [a,b]=[points[e.a],points[e.b]],path='M'+a+'L'+b;
   const width=widths.get(id);
   const [dx,dy]=minus(b,a),length=distance(a,b);
   const hitWidth=clamp(length*.2,2,kind==='radial'?5:12);
   return <g key={id} data-field-edge={id} data-selected={active} data-linked={axis}
    data-shared={e.faces.length===2} data-width={width}>
    <title>{'母边 '+(Math.min(e.a,e.b)+1)+'–'+(Math.max(e.a,e.b)+1)+
     (kind==='grid'?' · 整条织带':kind==='local'&&e.faces.length===2?' · 共边':'')}</title>
    {kind==='grid'&&width!==undefined&&<path className="pf-band" d={path} strokeWidth={width*pitch}/>}
    <path className="pf-stroke" d={path}/>
    <rect className="pf-hit" width={length} height={hitWidth} y={-hitWidth/2}
     transform={'translate('+a+') rotate('+Math.atan2(dy,dx)/deg+')'}/>
   </g>;
  })}
  {points.map((p,i)=>{
   const active=selected.has('vertex'+i);
   const crossing=kind==='grid'&&interior(i);
   const top=over.get(i);
   if(!crossing&&!active&&(kind==='radial'||neighbors[i].size<3))return null;
   const connected=[...neighbors[i]].map(j=>minus(points[j],p));
   const r=clamp(Math.min(...connected.map(v=>Math.hypot(...v)))*.2,2,10);
   const horizontal=connected.find(([x,y])=>Math.abs(x)>Math.abs(y)+1e-8||
    Math.abs(Math.abs(x)-Math.abs(y))<=1e-8&&x*y>0)??[1,0];
   const rotation=Math.atan2(horizontal[1],horizontal[0])/deg+(top==='vertical'?90:0);
   return <g key={i} data-field-vertex={i} data-selected={active} data-over={top}
    transform={'translate('+p+') rotate('+rotation+')'}>
    <title>{'母点 '+(i+1)+(top?(top==='vertical'?' · 竖压横':' · 横压竖')+'，再次点击切换':'')}</title>
    <circle r={r*1.2} fill="transparent"/>
    <circle className="pf-node" r={crossing?r:Math.min(r,3.5)}/>
    {top&&<g transform={'scale('+r/10+')'} pointerEvents="none">
     <path className="pf-under" d="M0 -9V-5M0 5V9"/>
     <path className="pf-over" d="M-9 0H9"/>
    </g>}
   </g>;
  })}
  {gauge&&<Handles g={gauge} size={size} active={editing?.handle}/>}
 </g>;
});
export default PatternFieldOverlay;
