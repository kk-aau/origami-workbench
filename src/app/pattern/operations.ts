import {buildFold} from '../../core/geometry';
import type {Doc} from '../../core/types';
import {startSimulationGraphPreparation} from '../simulationGraphPreparation';
import {arrayMesh} from './array';
import {applySolution,solveSketch} from './constraints';
import {evaluateScalar} from './expressions';
import {blankPattern,idFor,type EditorProps,type PatternDocument,type XY} from './model';
import {validateFaces} from './topology';
import {distance,minus,plus,relatedPoints,type Coords} from './viewport';

const pair=(a:string,b:string)=>JSON.stringify(a<b?[a,b]:[b,a]);

function sketch(name:string,vertices:XY[],faces:number[][]){
 const doc=blankPattern();
 doc.name=name;
 doc.points=vertices.map(([x,y])=>({id:idFor('p'),x,y}));
 const seen=new Set<string>();
 for(const face of faces){
  const points=face.map(i=>doc.points[i].id);
  doc.faces.push({id:idFor('f'),points});
  points.forEach((a,i)=>{
   const b=points[(i+1)%points.length],key=pair(a,b);
   if(seen.has(key))return;
   seen.add(key);
   doc.edges.push({id:idFor('e'),kind:'segment',a,b});
  });
 }
 return doc;
}

export function createUnit(sides:number):PatternDocument {
 if(!Number.isInteger(sides)||sides<3||sides>24)throw Error('请输入 3 到 24 之间的整数边数。');
 const ring=Array.from({length:sides},(_,i)=>i);
 const vertices:XY[]=sides===4?[[0,0],[1,0],[1,1],[0,1]]:ring.map(i=>{
  const angle=i*2*Math.PI/sides;
  return [.5+.5*Math.sin(angle),.5-.5*Math.cos(angle)];
 });
 return sketch(sides===4?'正方形单元':`正 ${sides} 边形单元`,vertices,[ring]);
}

export function createGrid(cols:number,rows:number):PatternDocument {
 if(![cols,rows].every(n=>Number.isSafeInteger(n)&&n>0))throw Error('行数和列数应为正整数。');
 if((cols+1)*(rows+1)>96)throw Error('方格超过 96 个顶点，请减少行数或列数。');
 const vertices:XY[]=[],faces:number[][]=[];
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
  const i=vertices.push([x/cols,y/rows])-1;
  if(x&&y)faces.push([i-cols-2,i-cols-1,i,i-1]);
 }
 return sketch(`${cols} × ${rows} 方格`,vertices,faces);
}

/** Extract only the CP subdivision. The original document and fold assignments stay independent. */
export async function fromCP(doc:Doc):Promise<PatternDocument>{
 const source={...doc,segments:doc.segments.filter(s=>s.assignment!=='A')};
 if(!source.segments.length)throw Error('当前 CP 没有可提取的纸边或折痕。');
 const {graph,warnings}=typeof Worker==='undefined'?buildFold(source):await startSimulationGraphPreparation(source).promise;
 if(warnings.length)throw Error(`请先修正 CP 再提取。 ${warnings[0]}`);
 if(!graph?.faces_vertices?.length)throw Error('当前 CP 没有可提取的闭合面，请先检查纸边。');
 const {vertices_coords:vertices,faces_vertices:faces}=graph;
 const hole=graph.faces_holes?.findIndex(holes=>holes.length>0)??-1;
 if(hole>=0)throw Error(`第 ${hole+1} 面含孔洞，无法无损提取。请先将带孔面分割成简单面。`);
 if(faces.length>96||vertices.length>96)throw Error(`当前 CP 有 ${vertices.length} 点、${faces.length} 面。请先简化到 96 点、96 面以内。`);
 const covered=new Set<string>();
 for(const [i,ring] of faces.entries()){
  if(ring.length<3||ring.length>24||new Set(ring).size!==ring.length||ring.some(v=>!vertices[v])){
   throw Error(`第 ${i+1} 面无法无损提取，请检查悬边、重复顶点或拆分为每面 3 到 24 个点。`);
  }
  ring.forEach((a,j)=>covered.add(pair(String(a),String(ring[(j+1)%ring.length]))));
 }
 // Every graph edge must be represented exactly once, including shared seams.
 for(const [i,[a,b]] of graph.edges_vertices.entries()){
  if(!covered.delete(pair(String(a),String(b))))throw Error(`第 ${i+1} 条边是悬边或重合边，无法完整提取。`);
 }
 if(covered.size||new Set(faces.flat()).size!==vertices.length)throw Error('当前 CP 的面环、边或顶点不完整，无法无损提取。');
 const xs=vertices.map(p=>p[0]),ys=vertices.map(p=>p[1]);
 const x0=Math.min(...xs),y0=Math.min(...ys),size=Math.max(Math.max(...xs)-x0,Math.max(...ys)-y0);
 if(!Number.isFinite(size)||size<=0)throw Error('当前 CP 已退化，请检查纸张和折痕坐标。');
 const normalized:XY[]=vertices.map(([x,y])=>[(x-x0)/size,(y-y0)/size]);
 const name=Array.from(doc.name.replace(/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/gu,' ').trim()||'当前 CP').slice(0,251).join('');
 const result=sketch(name+' · 母网',normalized,faces);
 return validateFaces(result,Object.fromEntries(result.points.map((p,i)=>[p.id,normalized[i]])));
}

export interface TransformSpec {
 axis?:[XY,XY];center:XY;turn:number;scale:number;offset:XY;copy:boolean;
}

// Coordinates share the canvas convention (positive y down). Displacements
// transform by the linear part only, without the pivot or final translation.
function similarity({axis,center,turn,scale,offset}:TransformSpec){
 if(![...center,turn,scale,...offset,...(axis?.flat()??[])].every(Number.isFinite)||scale<=0)
  throw Error('请输入有限数值，缩放倍率必须大于 0。');
 const degrees=turn%360,angle=degrees*Math.PI/180;
 // Keep quarter turns exact so repeated rotations close on the same grid.
 const c=scale*(degrees%180===90||degrees%180===-90?0:Math.cos(angle));
 const s=scale*(degrees%180===0?0:Math.sin(angle));
 const [dx,dy]=axis?minus(axis[1],axis[0]):[1,0];
 const len=Math.hypot(dx,dy);
 if(!len||!Number.isFinite(len))throw Error('镜像轴需要两个不同的有效点。');
 const u=dx/len,v=dy/len;
 function reflect([x,y]:XY):XY{
  const h=u*y-v*x;
  return [x+2*v*h,y-2*u*h];
 }
 const rotate=([x,y]:XY):XY=>[c*x-s*y,s*x+c*y];
 const vector=(p:XY)=>rotate(axis?reflect(p):p);
 function point(p:XY){
  const q=axis?plus(axis[0],reflect(minus(p,axis[0]))):p;
  return plus(!degrees&&scale===1?q:plus(center,rotate(minus(q,center))),offset);
 }
 return {point,vector};
}

function transformArray(doc:PatternDocument,spec:TransformSpec,map:ReturnType<typeof similarity>){
 const a={...doc.array};
 function numeric(key:'ux'|'uy'|'vx'|'vy'|'cx'|'cy'|'turn'){
  const value=a[key];
  if(typeof value==='string')throw Error('阵列参数 '+key+' 由公式驱动，请先解除公式关联。');
  return value;
 }
 if(a.kind==='grid'&&(spec.axis||spec.turn%360||spec.scale!==1)){
  [a.ux,a.uy]=map.vector([numeric('ux'),numeric('uy')]);
  [a.vx,a.vy]=map.vector([numeric('vx'),numeric('vy')]);
 }else if(a.kind==='radial'||a.kind==='spiral'){
  [a.cx,a.cy]=map.point([numeric('cx'),numeric('cy')]);
  if(spec.axis)a.turn=-numeric('turn');
 }
 if(Object.values(a).some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('变换后的阵列参数超出范围。');
 return a;
}

type Source=Pick<EditorProps,'doc'|'selection'|'coords'>;
function copyGeometry({doc,selection,coords}:Source,targets:Coords){
 const next={...doc,points:[...doc.points],edges:[...doc.edges],circles:[...doc.circles],faces:[...doc.faces],
  fold:{...doc.fold,overrides:{...doc.fold.overrides}}};
 const chosen=new Set(selection),include=({id}:{id:string})=>!selection.length||chosen.has(id);
 const faces=doc.faces.filter(include);
 const boundary=new Set(faces.flatMap(f=>f.points));
 const sides=new Set(faces.flatMap(f=>f.points.map((a,i)=>pair(a,f.points[(i+1)%f.points.length]))));
 const existing=[...new Set(doc.faces.flatMap(f=>f.points))];
 const xs=existing.map(p=>coords[p][0]),ys=existing.map(p=>coords[p][1]);
 const span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 const ids=new Map<string,string>();
 // Reuse coincident seam vertices, never a nearby unrelated construction point.
 for(const [id,[x,y]] of Object.entries(targets)){
  const eps=Number.EPSILON*16*span;
  const matches=boundary.has(id)?existing.filter(p=>distance(coords[p],[x,y])<=eps):[];
  if(matches.length>1)throw Error('接缝有多个重合点，无法确定共用顶点。');
  const fresh=matches[0]??idFor('p');
  ids.set(id,fresh);
  if(!matches.length)next.points.push({id:fresh,x,y});
 }
 const mapped=(id:string)=>ids.get(id)!;
 const segments=new Map(doc.edges.filter(e=>e.kind==='segment').map(e=>[pair(e.a,e.b),e.id]));
 for(const e of doc.edges)if(include(e)||e.kind==='segment'&&sides.has(pair(e.a,e.b))){
  const a=mapped(e.a),b=mapped(e.b),shared=e.kind==='segment'&&segments.get(pair(a,b));
  const id=shared||idFor('e');
  if(!shared)next.edges.push({...e,id,a,b});
  ids.set(e.id,id);
 }
 for(const circle of doc.circles.filter(include)){
  const id=idFor('circle');
  next.circles.push({id,center:mapped(circle.center),through:mapped(circle.through)});
  ids.set(circle.id,id);
 }
 for(const face of faces){
  const id=idFor('f');
  next.faces.push({id,points:face.points.map(mapped)});
  ids.set(face.id,id);
  for(const [key,value] of Object.entries(doc.fold.overrides)){
   if(key===face.id||key.startsWith(face.id+'@'))next.fold.overrides[id+key.slice(face.id.length)]={...value};
  }
 }
 return {doc:next,selection:selection.length?selection.map(mapped):[...ids.values()]};
}

/** One immutable edit. The caller can preview or discard it before adding a history entry. */
export function transformSketch(source:Source,spec:TransformSpec){
 const {doc,coords,selection}=source;
 if(doc.source!=='sketch')throw Error('递推母网请先解除关联，再变换草图。');
 const entities=new Set([...doc.points,...doc.edges,...doc.faces,...doc.circles].map(p=>p.id));
 if(selection.some(id=>!entities.has(id)))throw Error('请选择源草图对象，阵列实例需先解除关联。');
 const ids=selection.length?relatedPoints(doc,selection):doc.points.map(p=>p.id);
 if(!ids.length)throw Error('请先绘制或选择草图对象。');
 const map=similarity(spec),targets:Coords=Object.create(null);
 for(const id of ids){
  if(!coords[id])throw Error('点 '+id+' 的坐标无效，请先检查公式和约束。');
  const xy=map.point(coords[id]);
  if(!xy.every(Number.isFinite))throw Error('点 '+id+' 变换后超出数值范围。');
  targets[id]=xy;
 }
 if(!ids.some(id=>distance(targets[id],coords[id])>0))throw Error('变换后位置不变，请调整参数。');
 let result:{doc:PatternDocument;selection:string[]};
 if(spec.copy)result=copyGeometry(source,targets);
 else{
  // Persist the displayed solution, including neighbours already adjusted by
  // the solver before this edit. Do not revert them to an old initial guess.
  const current=doc.constraints.length?applySolution(doc,solveSketch(doc)):doc;
  const points=current.points.map((p,i)=>{
   const xy=targets[p.id];
   if(!xy||!distance(xy,coords[p.id]))return p;
   if(p.locked)throw Error('点 P'+(i+1)+' 已锁定，请先解锁。');
   if(typeof p.x==='string'||typeof p.y==='string')throw Error('点 P'+(i+1)+' 由公式驱动，请先解除坐标关联。');
   return {...p,x:xy[0],y:xy[1]};
  });
  const array=ids.length===doc.points.length?transformArray(doc,spec,map):doc.array;
  result={doc:{...doc,points,array},selection};
 }
 // Pin every vertex: solving must not absorb a conflicting edit by moving a neighbour.
 const next=result.doc;
 const {coords:solved,values}=solveSketch(next,spec.copy?[]:next.points.map(p=>p.id));
 for(const e of next.edges)if(!distance(solved[e.a],solved[e.b]))throw Error('线 '+e.id+' 退化为零长边。');
 for(const c of next.circles)if(!distance(solved[c.center],solved[c.through]))throw Error('圆 '+c.id+' 的半径退化为零。');
 const checked=validateFaces(next,solved);
 if(checked.array.kind!=='single')arrayMesh(checked,solved,v=>evaluateScalar(v,values));
 return {...result,doc:checked,coords:solved};
}
