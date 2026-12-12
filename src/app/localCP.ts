import {type Doc,type DrawingObject,type Point,type Segment,validateDoc} from '../core/types';
import {type Bounds2,BoundsIndex} from '../core/boundsIndex';
import {interpolate} from '../core/geometry';
import {materialOrientation} from '../core/materialTraceGeometry';
import {hasMaterialTopology} from '../core/materialTopology';
import {pointBounds} from '../core/pointBounds';
import {validatePaperShape} from './paperShapes';
import {splitEditableSegmentsWithMap} from './planarize';

export interface LocalCPSelection {bounds:Bounds2;doc:Doc;sourceIds:Map<string,string>;alignedSources?:Map<string,Edge>}
type Edge={a:Point;b:Point;localCPFrame?:true};
const samePoint=(p:Point,q:Point)=>p[0]===q[0]&&p[1]===q[1];
const inBox=(p:Point,[x,y,r,b]:Bounds2)=>p[0]>=x&&p[1]>=y&&p[0]<=r&&p[1]<=b;
const edgeBox=({a,b}:Edge):Bounds2=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
const onFrame=(e:Edge,b:Bounds2)=>[0,1].some(i=>e.a[i]===e.b[i]&&(e.a[i]===b[i]||e.a[i]===b[i+2]));

/** Clip using the original endpoints. Pin each intersection to its exact box side
 * so a sloping paper edge and its synthetic continuation share the same vertex. */
function clipped<T extends Edge>(s:T,box:Bounds2):T|null {
 if(inBox(s.a,box)&&inBox(s.b,box))return s;
 let lo=0,hi=1;const from:Partial<Record<0|1,number>>={},to:Partial<Record<0|1,number>>={};
 for(const i of [0,1] as const){
  const d=s.b[i]-s.a[i];
  if(!d){if(s.a[i]<box[i]||s.a[i]>box[i+2])return null;continue;}
  const near=box[d>0?i:i+2],far=box[d>0?i+2:i];
  const t=(near-s.a[i])/d,u=(far-s.a[i])/d;
  if(t>=lo){if(t>lo){delete from[0];delete from[1];}lo=t;from[i]=near;}
  if(u<=hi){if(u<hi){delete to[0];delete to[1];}hi=u;to[i]=far;}
  if(lo>=hi)return null;
 }
 function endpoint(t:number,pins:typeof from):Point{
  const p=t===0?s.a:t===1?s.b:interpolate(s.a,s.b,t);
  return [pins[0]??Math.max(box[0],Math.min(box[2],p[0])),pins[1]??Math.max(box[1],Math.min(box[3],p[1]))];
 }
 const a=endpoint(lo,from),b=endpoint(hi,to);
 return samePoint(a,b)?null:{...s,a,b};
}

function regionBoundary(edges:Edge[],box:Bounds2){
 const [left,top,right,bottom]=box;
 const corners:Point[]=[[left,top],[right,top],[right,bottom],[left,bottom]];
 const sides=corners.map((a,i)=>({a,b:corners[(i+1)%4]}));
 const pieces:Edge[]=[],cuts=sides.map(({a,b},i)=>new Set([a[i%2],b[i%2]]));
 for(const s of edges){
  const part=clipped(s,box);
  if(!part)continue;
  for(const p of [part.a,part.b])sides.forEach(({a},i)=>{
   const axis=i%2,normal=1-axis;if(p[normal]===a[normal])cuts[i].add(p[axis]);
  });
  if(!onFrame(part,box))pieces.push(part);
 }
 const index=new BoundsIndex(edges.map(edgeBox));
 // A ray toward the interior classifies the material immediately inside the
 // frame. An existing coincident paper edge is thereby included exactly once.
 sides.forEach(({a},i)=>{
  const axis=i%2,normal=1-axis,forward=i===0||i===3;
  const point=(v:number):Point=>axis===0?[v,a[1]]:[a[0],v];
  const ticks=Array.from(cuts[i]).sort((l,r)=>l-r);
  for(let j=1;j<ticks.length;j++){
   const mid=point(ticks[j-1]/2+ticks[j]/2),rayEnd:Point=[...mid];rayEnd[normal]=forward?Infinity:-Infinity;
   let inside=false,onPaperEdge=false;
   for(const k of index.query(edgeBox({a:mid,b:rayEnd}))){
    const s=edges[k];
    if(!s.localCPFrame&&s.a[normal]===a[normal]&&s.b[normal]===a[normal]
      &&Math.min(s.a[axis],s.b[axis])<=ticks[j-1]&&Math.max(s.a[axis],s.b[axis])>=ticks[j])onPaperEdge=true;
    if((s.a[axis]>mid[axis])===(s.b[axis]>mid[axis]))continue;
    const turn=materialOrientation(s.a,s.b,mid);
    const direction=Math.sign(s.b[axis]-s.a[axis])*(axis===0?1:-1);
    if(turn*direction*(forward?-1:1)>0)inside=!inside;
   }
   if(inside)pieces.push({a:point(ticks[j-1]),b:point(ticks[j]),...(!onPaperEdge&&{localCPFrame:true})});
  }
 });
 return pieces;
}

/** Material is the even/odd interior of the clipped loops, including holes. */
function paperRegion(edges:Edge[]){
 const index=new BoundsIndex(edges.map(edgeBox));
 function contains(p:Point,includeBoundary=true){
  let inside=false;
  for(const k of index.query([p[0],p[1],Infinity,p[1]])){
   const s=edges[k],turn=materialOrientation(s.a,s.b,p);
   if(!turn&&inBox(p,edgeBox(s)))return includeBoundary;
   if((s.a[1]>p[1])!==(s.b[1]>p[1])&&turn*Math.sign(s.b[1]-s.a[1])>0)inside=!inside;
  }
  return inside;
 }
 function parts<T extends Edge>(edge:T,includeBoundary:boolean):T[]{
  if(samePoint(edge.a,edge.b))return contains(edge.a,includeBoundary)?[edge]:[];
  const candidates=index.query(edgeBox(edge));
  if(!candidates.length)return contains(interpolate(edge.a,edge.b,.5),includeBoundary)?[edge]:[];
  const axis=Math.abs(edge.b[0]-edge.a[0])>=Math.abs(edge.b[1]-edge.a[1])?0:1;
  const delta=edge.b[axis]-edge.a[axis];
  const cuts=new Map<number,Point>([[0,edge.a],[1,edge.b]]);
  for(const k of candidates){
   const s=edges[k];
   const a=materialOrientation(edge.a,edge.b,s.a),b=materialOrientation(edge.a,edge.b,s.b);
   for(const [turn,p] of [[a,s.a],[b,s.b]] as const){
    const t=(p[axis]-edge.a[axis])/delta;
    if(turn===0&&t>0&&t<1)cuts.set(t,p);
   }
   if(a*b>=0||materialOrientation(s.a,s.b,edge.a)*materialOrientation(s.a,s.b,edge.b)>=0)continue;
   const dx=edge.b[0]-edge.a[0],dy=edge.b[1]-edge.a[1],ex=s.b[0]-s.a[0],ey=s.b[1]-s.a[1];
   const t=((s.a[0]-edge.a[0])*ey-(s.a[1]-edge.a[1])*ex)/(dx*ey-dy*ex);
   if(!(t>0&&t<1))throw Error('截取线段与纸边的交点过近，请微调选框。');
   cuts.set(t,interpolate(edge.a,edge.b,t));
  }
  const times=[...cuts.keys()].sort((a,b)=>a-b),pieces:T[]=[];
  for(let i=1;i<times.length;i++){
   if(!contains(interpolate(edge.a,edge.b,(times[i-1]+times[i])/2),includeBoundary))continue;
   const a=cuts.get(times[i-1])!,b=cuts.get(times[i])!,prev=pieces.at(-1);
   if(prev&&samePoint(prev.b,a))prev.b=b;else pieces.push({...edge,a,b});
  }
  return pieces;
 }
 function containsCircle(o:Extract<DrawingObject,{kind:'circle'}>){
  const [x,y]=o.center,r=o.radius,angles=new Set([0,2*Math.PI]);
  for(const k of index.query([x-r,y-r,x+r,y+r])){
   const e=edges[k],dx=e.b[0]-e.a[0],dy=e.b[1]-e.a[1];
   const t=Math.max(0,Math.min(1,((x-e.a[0])*dx+(y-e.a[1])*dy)/(dx*dx+dy*dy)));
   const near=Math.hypot(e.a[0]+dx*t-x,e.a[1]+dy*t-y);
   const far=Math.max(Math.hypot(e.a[0]-x,e.a[1]-y),Math.hypot(e.b[0]-x,e.b[1]-y));
   if(near<r&&far>r)throw Error('所选区域截断了辅助圆。请框住完整圆周，或移动选框避开圆周。');
   const points:Point[]=[e.a,e.b];
   if(near===r)points.push([e.a[0]+dx*t,e.a[1]+dy*t]);
   for(const p of points)if(Math.hypot(p[0]-x,p[1]-y)===r)angles.add((Math.atan2(p[1]-y,p[0]-x)+Math.PI*2)%(Math.PI*2));
  }
  // No edge crosses the circumference in its interior. A polygon vertex
  // on the circle can still change sides, so classify each intervening arc.
  const sorted=[...angles].sort((a,b)=>a-b);let inside:boolean|undefined;
  for(let i=1;i<sorted.length;i++){
   const angle=(sorted[i-1]+sorted[i])/2,part=contains([x+r*Math.cos(angle),y+r*Math.sin(angle)],false);
   if(inside!==undefined&&inside!==part)throw Error('所选区域截断了辅助圆。请框住完整圆周，或移动选框避开圆周。');
   inside=part;
  }
  return inside===true;
 }
 return {contains,parts,containsCircle};
}

function circleFits(o:Extract<DrawingObject,{kind:'circle'}>,r:Bounds2){
 return inBox([o.center[0]-o.radius,o.center[1]-o.radius],r)&&inBox([o.center[0]+o.radius,o.center[1]+o.radius],r);
}

function availableId(base:string,used:Set<string>){
 let id=base,i=1;while(used.has(id))id=base+':'+(++i);used.add(id);return id;
}

function boundaryDimensions(edges:Edge[]){
 const {minX,minY,maxX,maxY}=pointBounds(edges.flatMap(e=>[e.a,e.b]));
 const paper={width:maxX-minX,height:maxY-minY};
 const tolerance=16*Number.EPSILON*Math.max(paper.width,paper.height,Math.abs(minX),Math.abs(minY),Math.abs(maxX),Math.abs(maxY));
 return {paper,tolerance};
}

/** An imported crease pattern can compute the same seam endpoint from two
 * directions. Calibrate only isolated, mutually unique dangling vertices
 * in the clipping copy; never weld vertices of already closed rings. */
function sourcePaperBoundary(edges:Edge[]):Edge[]{
 const {tolerance}=boundaryDimensions(edges);
 const vertices=new Map<string,{point:Point;degree:number}>();
 const key=(p:Point)=>p.join(',');
 for(const e of edges)for(const point of [e.a,e.b]){
  const k=key(point),v=vertices.get(k);
  if(v)v.degree++;else vertices.set(k,{point,degree:1});
 }
 const ends=[...vertices.values()],replacements=new Map<string,Point>();
 if(ends.some(v=>v.degree===1)){
  const index=new BoundsIndex(ends.map(({point:[x,y]})=>[x,y,x,y]));
  const partners=ends.map(({point:[x,y],degree},i)=>{
   if(degree!==1)return -1;
   const nearby=index.query([x,y,x,y],tolerance).filter(j=>j!==i&&Math.hypot(ends[j].point[0]-x,ends[j].point[1]-y)<=tolerance);
   return nearby.length===1?nearby[0]:-1;
  });
  partners.forEach((j,i)=>{
   if(j>i&&partners[j]===i)replacements.set(key(ends[j].point),ends[i].point);
  });
 }
 return edges.map(({a,b,localCPFrame})=>({a:replacements.get(key(a))??a,b:replacements.get(key(b))??b,...(localCPFrame&&{localCPFrame})}));
}

function validatedOutline(boundary:Edge[]){
 const {paper}=boundaryDimensions(boundary);
 validatePaperShape({paper,boundary:boundary.map(({a,b})=>({a,b}))});
 return paper;
}

/** A file may contain several drawings. Keep whole contours, including holes
 * enclosing the selection, so an unrelated drawing cannot affect the crop. */
function boundaryForSelection(edges:Edge[],box:Bounds2):Edge[]{
 const calibrated=sourcePaperBoundary(edges);
 const incident=new Map<string,Edge[]>();
 for(const edge of calibrated)for(const p of [edge.a,edge.b]){
  const key=p.join(','),list=incident.get(key);
  if(list)list.push(edge);else incident.set(key,[edge]);
 }
 const unseen=new Set(calibrated),selected=new Set<Edge>();
 for(const seed of unseen){
  const component=[seed];
  unseen.delete(seed);
  for(const edge of component)for(const p of [edge.a,edge.b]){
   const key=p.join(','),list=incident.get(key);
   if(!list)continue;
   incident.delete(key);
   for(const next of list)if(unseen.delete(next))component.push(next);
  }
  const {minX,minY,maxX,maxY}=pointBounds(component.flatMap(e=>[e.a,e.b]));
  if(maxX<box[0]||minX>box[2]||maxY<box[1]||minY>box[3])continue;
  for(const edge of component)selected.add(edge);
 }
 const relevant=calibrated.filter(edge=>selected.has(edge));
 if(relevant.length)validatedOutline(relevant);
 return relevant;
}

function clippedOutline(edges:Edge[],box:Bounds2){
 function outline(source:Edge[]){
  const boundary=regionBoundary(source,box);
  if(!boundary.length)return null;
  return {boundary,paper:validatedOutline(boundary)};
 }
 try{return outline(edges);}
 catch(error){
  // A frame side and an imported paper side can differ by roundoff at
  // consecutive vertices, producing an unrepresentable sliver at a corner.
  // Retry only after checking the aligned source still has every closed loop.
  const {tolerance}=boundaryDimensions(edges);
  const pin=(value:number,min:number,max:number)=>{
   if(Math.abs(value-min)<=tolerance&&Math.abs(value-min)<Math.abs(value-max))return min;
   return Math.abs(value-max)<=tolerance?max:value;
  };
  const align=([x,y]:Point):Point=>[pin(x,box[0],box[2]),pin(y,box[1],box[3])];
  const aligned=edges.map(e=>({...e,a:align(e.a),b:align(e.b)}));
  if(aligned.every((e,i)=>samePoint(e.a,edges[i].a)&&samePoint(e.b,edges[i].b)))throw error;
  validatedOutline(aligned);
  return outline(aligned);
 }
}

/** A frame through a row of imported vertices can be a few ulps from a
 * substantial crease along that row. Pin its common coordinate on the
 * clipping copy. An isolated crease tip is still clipped at the exact frame. */
function localClipCoordinates(edges:Edge[],segments:Segment[],box:Bounds2,tolerance:number){
 if(!(tolerance>0)||Math.min(box[2]-box[0],box[3]-box[1])<=2*tolerance)return {boundary:edges,crease:(s:Segment)=>s};
 const supported=box.map((side,k)=>{
  const axis=k%2,span=1-axis;
  return segments.some(s=>s.assignment!=='A'&&Math.abs(s.a[axis]-side)<=tolerance&&Math.abs(s.b[axis]-side)<=tolerance
   &&Math.min(box[span+2],Math.max(s.a[span],s.b[span]))-Math.max(box[span],Math.min(s.a[span],s.b[span]))>tolerance);
 });
 const framePoint=(p:Point):Point=>{
  let q=p;
  for(let k=0;k<4;k++){
   const axis=k%2;
   if(!supported[k]||p[axis]===box[k]||Math.abs(p[axis]-box[k])>tolerance)continue;
   if(q===p)q=[...p];
   q[axis]=box[k];
  }
  return q;
 };
 let boundary=edges.map(e=>({...e,a:framePoint(e.a),b:framePoint(e.b)}));
 if(boundary.some((e,i)=>e.a!==edges[i].a||e.b!==edges[i].b)){
  // The alignment must not merge rings, close a real notch or collapse
  // a constituent paper edge. Fall back to the exact frame in that case.
  try{validatedOutline(boundary);}
  catch{boundary=edges;supported.fill(false);}
 }
 const points=[...new Map(boundary.flatMap(e=>[e.a,e.b]).map(p=>[p.join(','),p])).values()];
 // Each paper vertex belongs to the cells covering its roundoff neighbourhood.
 // A crease endpoint then needs only one lookup, even in a large drawing.
 const cells=new Map<number,Map<number,Point[]>>(),cellSize=8*tolerance;
 for(const p of points){
  const margin=2*tolerance;
  for(let cx=Math.floor((p[0]-margin)/cellSize);cx<=Math.floor((p[0]+margin)/cellSize);cx++){
   let column=cells.get(cx);
   if(!column){column=new Map();cells.set(cx,column);}
   for(let cy=Math.floor((p[1]-margin)/cellSize);cy<=Math.floor((p[1]+margin)/cellSize);cy++){
    const bucket=column.get(cy);
    if(bucket)bucket.push(p);else column.set(cy,[p]);
   }
  }
 }
 const creaseEnd=(p:Point):Point=>{
  const q=framePoint(p),[x,y]=q;
  const bucket=cells.get(Math.floor(x/cellSize))?.get(Math.floor(y/cellSize));
  if(!bucket)return q;
  let match:Point|undefined;
  for(const v of bucket)if(Math.hypot(v[0]-x,v[1]-y)<=tolerance){
   if(match)return q;
   match=v;
  }
  return match??q;
 };
 function crease(s:Segment){
  if(s.assignment==='A'||Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1])<=tolerance)return s;
  const a=creaseEnd(s.a),b=creaseEnd(s.b);
  return samePoint(a,b)||samePoint(a,s.a)&&samePoint(b,s.b)?s:{...s,a,b};
 }
 return {boundary,crease};
}

export function createLocalCP(source:Doc,a:Point,b:Point):LocalCPSelection {
 validateDoc(source);
 if(![...a,...b].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)||a[0]===b[0]||a[1]===b[1])throw Error('请框选具有宽度和高度的有效区域。');
 const box=edgeBox({a,b}),originalBoundary=source.segments.filter(s=>s.assignment==='B');
 if(hasMaterialTopology(source)||['materialCurveModel','materialCurveConstruction','curveDesign'].some(k=>Object.hasOwn(source.metadata??{},k)))throw Error('含参数构造或材料拓扑的工程无法独立裁取普通 CP。');
 const {width,height}=source.paper;
 const corners:Point[]=[[0,0],[width,0],[width,height],[0,height]];
 const sourceEdges=originalBoundary.length?boundaryForSelection(originalBoundary,box):corners.map((a,i)=>({a,b:corners[(i+1)%4]}));
 if(!sourceEdges.length)throw Error('所选范围内没有纸面。');
 // An endpoint can move by one frame alignment and one paper-vertex
 // alignment. Only segments within both allowances can reach the crop.
 const {tolerance}=boundaryDimensions(sourceEdges),padding=2*tolerance;
 const [left,top,right,bottom]=box;
 const nearby=source.segments.filter(({a,b})=>Math.max(a[0],b[0])>=left-padding&&Math.min(a[0],b[0])<=right+padding
  &&Math.max(a[1],b[1])>=top-padding&&Math.min(a[1],b[1])<=bottom+padding);
 const calibrated=localClipCoordinates(sourceEdges,nearby,box,tolerance);
 const outline=clippedOutline(calibrated.boundary,box);
 if(!outline)throw Error('所选范围内没有纸面。');
 const {paper,boundary}=outline;
 const region=paperRegion(boundary);
 const used=new Set([...source.segments,...source.objects??[]].map(o=>o.id)),sourceIds=new Map<string,string>();
 const editableParts=<T extends Edge&{id:string}>(s:T,includeBoundary:boolean):T[]=>{
  const clip=clipped(s,box);if(!clip)return [];
  return region.parts(clip,includeBoundary).map((e,i)=>{
   const id=i?availableId(s.id+':local',used):s.id;
   sourceIds.set(id,s.id);return {...e,id};
  });
 };
 const segments:Segment[]=boundary.map((e,i)=>({...e,id:availableId('local-boundary-'+i,used),assignment:'B',angle:0}));
 const alignedSources=new Map<string,Edge>();
 for(const original of nearby){
  if(original.assignment==='B')continue;
  const s=calibrated.crease(original);
  if(onFrame(s,box))continue;
  const pieces=editableParts(s,false);
  if(pieces.length&&s!==original)alignedSources.set(s.id,s);
  for(const piece of pieces)segments.push(piece);
 }
 const objects:DrawingObject[]=[];
 for(const o of source.objects??[]){
  if(o.kind==='mark'){for(const piece of editableParts(o,true))objects.push(piece);}
  else if(o.kind==='text'?region.contains(o.position):region.containsCircle(o))objects.push(o);
 }
 const doc:Doc={schemaVersion:2,name:source.name+' · 局部 CP',paper,segments,objects};
 const patterns=source.metadata?.paperPatterns;if(patterns)doc.metadata={paperPatterns:patterns};
 validateDoc(doc);
 const prepared=splitEditableSegmentsWithMap(doc);
 const generated=new Map<string,string>(),initialIds=new Set(doc.segments.map(s=>s.id));
 const collisions=prepared.doc.segments.filter(s=>!initialIds.has(s.id)&&used.has(s.id));
 if(collisions.length){
  for(const s of prepared.doc.segments)used.add(s.id);
  for(const s of collisions)generated.set(s.id,availableId('local:'+s.id,used));
 }
 for(const s of segments){
  if(s.assignment==='B')continue;
  for(const id of prepared.descendants.get(s.id)!)sourceIds.set(generated.get(id)??id,sourceIds.get(s.id)!);
 }
 if(generated.size)prepared.doc.segments=prepared.doc.segments.map(s=>generated.has(s.id)?{...s,id:generated.get(s.id)!}:s);
 return {bounds:box,doc:structuredClone(prepared.doc),sourceIds,alignedSources};
}

function sameItem(a:Segment|DrawingObject,b:Segment|DrawingObject):boolean{
 if('assignment' in a)return 'assignment' in b&&a.assignment===b.assignment&&a.angle===b.angle&&a.displayColor===b.displayColor&&samePoint(a.a,b.a)&&samePoint(a.b,b.b);
 if(!('kind' in b)||a.color!==b.color)return false;
 if(a.kind==='circle')return b.kind==='circle'&&a.radius===b.radius&&samePoint(a.center,b.center);
 if(a.kind==='text')return b.kind==='text'&&a.text===b.text&&a.fontSize===b.fontSize&&samePoint(a.position,b.position);
 return b.kind==='mark'&&samePoint(a.a,b.a)&&samePoint(a.b,b.b);
}

function localCPItems(doc:Doc){
 const items=new Map<string,Segment|DrawingObject>();
 for(const s of doc.segments)if(s.assignment!=='B')items.set(s.id,s);
 for(const object of doc.objects??[])items.set(object.id,object);
 return items;
}

function localCPEdits(base:Doc,edited:Doc){
 const before=localCPItems(base),after=localCPItems(edited),changed=new Set<string>();
 for(const [id,item] of before){
  const next=after.get(id);
  if(!next||!sameItem(item,next))changed.add(id);
 }
 for(const id of after.keys())if(!before.has(id))changed.add(id);
 return {before,after,changed};
}

/** Only content that the local editor can write back counts as an edit. */
export function localCPHasChanges(base:Doc,edited:Doc):boolean{
 if(base.segments===edited.segments&&base.objects===edited.objects)return false;
 return localCPEdits(base,edited).changed.size>0;
}

/** Allow a boundary to be subdivided by ordinary editing tools. Only its
 * geometric coverage matters; the source keeps its original boundary IDs. */
function sameBoundary(a:Segment[],b:Segment[]){
 if(a.length===b.length&&a.every((s,i)=>sameItem(s,b[i])))return true;
 // Normal editor intersection splitting interpolates points on a sloping
 // border. A reconstructed point can miss its supporting line by a few ulps.
 function collinear(s:Edge,e:Edge,tolerance:number){
  const length=(v:Edge)=>Math.hypot(v.b[0]-v.a[0],v.b[1]-v.a[1]);
  const [line,part]=length(s)>=length(e)?[s,e]:[e,s],len=length(line);
  if(!len)return false;
  const ux=(line.b[0]-line.a[0])/len,uy=(line.b[1]-line.a[1])/len;
  return [part.a,part.b].every(p=>Math.abs(ux*(p[1]-line.a[1])-uy*(p[0]-line.a[0]))<=tolerance);
 }
 function covers(edges:Segment[],target:Segment[]){
  const index=new BoundsIndex(edges.map(edgeBox));
  return target.every(s=>{
   const axis=Math.abs(s.a[0]-s.b[0])>=Math.abs(s.a[1]-s.b[1])?0:1;
   const lo=Math.min(s.a[axis],s.b[axis]),hi=Math.max(s.a[axis],s.b[axis]);
   if(lo===hi)return false;
   const tolerance=16*Number.EPSILON*Math.max(...s.a.map(Math.abs),...s.b.map(Math.abs),hi-lo);
   const spans=index.query(edgeBox(s),tolerance).map(i=>edges[i]).filter(e=>collinear(s,e,tolerance))
    .map(e=>[Math.min(e.a[axis],e.b[axis]),Math.max(e.a[axis],e.b[axis])]).sort((x,y)=>x[0]-y[0]);
   let end=lo;for(const [l,r] of spans){if(l>end+tolerance)return false;end=Math.max(end,r);if(end>=hi-tolerance)return true;}return false;
  });
 }
 if(!covers(a,b)||!covers(b,a))return false;
 // Coverage also holds for a duplicated boundary edge, which would toggle
 // the even/odd material test twice. Require complete closed simple rings.
 const bounds=pointBounds(b.flatMap(e=>[e.a,e.b]));
 validatePaperShape({paper:{width:bounds.maxX-bounds.minX,height:bounds.maxY-bounds.minY},boundary:b.map(({a,b})=>({a,b}))});
 return true;
}

export function applyLocalCP(source:Doc,selection:LocalCPSelection,edited:Doc):Doc{
 validateDoc(edited);
 const base=selection.doc,box=selection.bounds,editedBoundary=edited.segments.filter(s=>s.assignment==='B');
 if(base.paper.width!==edited.paper.width||base.paper.height!==edited.paper.height||
  !sameBoundary(base.segments.filter(s=>s.assignment==='B'),editedBoundary))throw Error('局部 CP 的纸张轮廓已改变。请还原截取边界后再应用。');
 if(edited.background||JSON.stringify(edited.metadata??{})!==JSON.stringify(base.metadata??{}))throw Error('底图和整纸设置不能写回局部区域，请先还原这些设置。');
 const {before,after,changed}=localCPEdits(base,edited);
 if(!changed.size)return source;
 const segments:Segment[]=[],objects:DrawingObject[]=[];
 const originals=new Map([...source.segments,...source.objects??[]].map(o=>[o.id,o]));
 const used=new Set([...originals.keys(),...after.keys()]);
 const outputId=(id:string)=>originals.has(id)&&!before.has(id)?availableId(id,used):id;
 function restoreEndpoints<T extends Edge>(piece:T,owner:string,baseline:Edge):T{
  const aligned=selection.alignedSources?.get(owner),original=originals.get(owner);
  if(!aligned||!original||!('a' in original))return piece;
  const frame=clipped(aligned,box),originalFrame=clipped(original,box);
  const restore=(p:Point):Point=>{
   if(!samePoint(p,baseline.a)&&!samePoint(p,baseline.b))return p;
   if(samePoint(p,aligned.a))return original.a;
   if(samePoint(p,aligned.b))return original.b;
   if(frame&&originalFrame){
    if(samePoint(p,frame.a))return originalFrame.a;
    if(samePoint(p,frame.b))return originalFrame.b;
   }
   if(!materialOrientation(original.a,original.b,p))return p;
   // Paper edges and intersections inside the frame can also cut an aligned
   // crease. Map the known cut's position along that crease back to its owner.
   const axis=Math.abs(aligned.b[0]-aligned.a[0])>=Math.abs(aligned.b[1]-aligned.a[1])?0:1;
   const t=(p[axis]-aligned.a[axis])/(aligned.b[axis]-aligned.a[axis]);
   return t>0&&t<1?interpolate(original.a,original.b,t):p;
  };
  return {...piece,a:restore(piece.a),b:restore(piece.b)};
 }
 const removed=new Map<string,Edge[]>();
 for(const id of changed){
  const initial=before.get(id);if(!initial||!('a' in initial))continue;
  const owner=selection.sourceIds.get(id)??id;
  const span=restoreEndpoints(initial,owner,initial),parts=removed.get(owner);
  if(parts)parts.push(span);else removed.set(owner,[span]);
 }
 function outside<T extends Edge&{id:string}>(original:T):T[]{
  const parts=removed.get(original.id);if(!parts)return [original];
  const rest:T[]=[],axis=Math.abs(original.b[0]-original.a[0])>=Math.abs(original.b[1]-original.a[1])?0:1;
  const sign=Math.sign(original.b[axis]-original.a[axis]);
  parts.sort((l,r)=>sign*(l.a[axis]-r.a[axis]));
  let start=original.a;
  const keep=(a:Point,b:Point)=>{if(!samePoint(a,b))rest.push({...original,id:availableId(original.id+':outside',used),a,b});};
  for(const piece of parts){keep(start,piece.a);start=piece.b;}
  keep(start,original.b);return rest;
 }
 for(const s of source.segments)for(const kept of outside(s))segments.push(kept);
 for(const o of source.objects??[]){
  if(o.kind==='mark'){for(const kept of outside(o))objects.push(kept);}
  else if(!before.has(o.id)||!changed.has(o.id))objects.push(o);
 }
 const region=paperRegion(editedBoundary);
 for(const o of after.values()){
  if(!changed.has(o.id))continue;
  let fits:boolean;
  if('a' in o){
   const prior=before.get(o.id);
   if(prior&&'a' in prior&&('assignment' in prior)===('assignment' in o)&&samePoint(prior.a,o.a)&&samePoint(prior.b,o.b))fits=true;
   else{
    const parts=region.parts(o,'kind' in o);
    fits=parts.length===1&&samePoint(parts[0].a,o.a)&&samePoint(parts[0].b,o.b);
   }
  }else fits=o.kind==='text'?region.contains(o.position):circleFits(o,box)&&region.containsCircle(o);
  if(!fits)throw Error('修改后的折痕或辅助对象超出了截取纸面，请调整后再应用。');
  if('assignment' in o){
   if(onFrame(o,box))throw Error('新增的折痕与截取框边重合，请移入框内后再应用。');
   const owner=selection.sourceIds.get(o.id),prior=before.get(o.id);
   segments.push({...structuredClone(owner&&prior&&'assignment' in prior?restoreEndpoints(o,owner,prior):o),id:outputId(o.id)});
  }else objects.push({...structuredClone(o),id:outputId(o.id)});
 }
 const result:Doc={...source,segments};
 if(source.objects||objects.length)result.objects=objects;
 if([...changed].some(id=>{const a=before.get(id),b=after.get(id);return (a&&'assignment' in a&&a.assignment!=='A')||(b&&'assignment' in b&&b.assignment!=='A');}))delete result.flatFold;
 validateDoc(result);
 return result;
}
