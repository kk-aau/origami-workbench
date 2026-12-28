import {sketchArrangement} from './methods';
import {spiralSize,spiralSource,detachedSource,type SpiralSource} from './spiral';
import {evaluateScalar,evaluateVariables} from './expressions';
import {detachDesign} from './fieldCommands';
import {materialPointInside} from '../../core/materialTraceGeometry';
import {polygonArea} from '../../core/polygonArea';
import {idFor,type Mesh,type PatternDocument,type Resolve,type Scalar,type XY} from './model';
import {distance,minus} from './viewport';

// Relative to the finite drawing, as in the sketch splitter. Coordinates in
// the document and the mesh remain in design units.
const eps=1e-8;
const valid=(p:XY)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const dot=([x,y]:XY,[u,v]:XY)=>x*u+y*v;
const cross=([x,y]:XY,[u,v]:XY)=>x*v-y*u;
const key=(a:number,b:number)=>a<b?a+'/'+b:b+'/'+a;
const sides=(r:number[])=>r.map((a,i)=>[a,r[(i+1)%r.length]] as const);

function extent(points:XY[]){
 if(!points.every(valid))throw Error('阵列出现非有限坐标，请检查旋转中心、格矢或递推倍率。');
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const x=Math.min(...xs),y=Math.min(...ys);
 const span=Math.max(Math.max(...xs)-x,Math.max(...ys)-y);
 if(!(span>0&&Number.isFinite(span)))throw Error('母网顶点重合或坐标范围超限。');
 return {span,x,y};
}

/** Only weld across different instances. Never collapse distinct vertices of
 * the source, even when the same drawing contains another valid seam. */
function weld(copies:XY[][],vertices:XY[]){
 const {x,y,span}=extent(copies.flat());
 const buckets=new Map<string,number[]>();
 return copies.map((copy,i)=>{
  const used=new Set<number>();
  return copy.map(p=>{
   const u=Math.floor((p[0]-x)/span/eps),v=Math.floor((p[1]-y)/span/eps);
   let index=-1;
   for(let a=u-1;a<=u+1;a++)for(let b=v-1;b<=v+1;b++){
    for(const k of buckets.get(a+','+b)??[]){
     if(distance(p,vertices[k])>eps*span)continue;
     if(index>=0)throw Error('多个接缝候选点过近，请调整阵列。');
     index=k;
    }
   }
   if(index<0){
    index=vertices.push(p)-1;
    const id=u+','+v,cell=buckets.get(id)??[];
    cell.push(index);buckets.set(id,cell);
   }
   if(used.has(index))throw Error('第 '+(i+1)+' 个单元有零长边或顶点重合，请检查坐标、共享点和缩放。');
   used.add(index);
   return index;
  });
 });
}

function instances(doc:PatternDocument,points:XY[],resolve:Resolve){
 const a=sketchArrangement(doc),result:{suffix:string;copy:XY[]}[]=[];
 const number=(value:Scalar)=>{
  const n=resolve(value);
  if(!Number.isFinite(n))throw Error('阵列参数须为有限数。');
  return n;
 };
 const integer=(value:Scalar)=>{
  const n=number(value);
  if(!Number.isSafeInteger(n)||n<1)throw Error('行、列和重复次数须为正整数。');
  return n;
 };
 const check=(count:number)=>{
  if(count*doc.faces.length>192)throw Error('阵列展开超过 192 个面，请减少重复次数或简化单元。');
 };
 if(a.kind==='single')return [{suffix:'',copy:points}];
 if(a.kind==='grid'){
  const cols=integer(a.columns),rows=integer(a.rows);
  check(cols*rows);
  const u:XY=[number(a.ux),number(a.uy)],v:XY=[number(a.vx),number(a.vy)];
  const du=Math.hypot(...u),dv=Math.hypot(...v);
  if(cols>1&&!du||rows>1&&!dv)throw Error('重复方向的格矢不能为零。');
  if(cols>1&&rows>1&&Math.abs(cross(u,v))<=eps*du*dv)throw Error('二维格阵的两个格矢不能共线。');
  // Reflect alternate columns in the perpendicular bisector of the source's
  // projection on U. This is an isometry, including for a rotated cell.
  const normal:XY=du?[u[0]/du,u[1]/du]:[1,0];
  const projections=points.map(p=>dot(minus(p,points[0]),normal));
  const sum=Math.min(...projections)+Math.max(...projections);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const copy=points.map(([x,y],k):XY=>{
    const shift=a.mirror&&i%2?sum-2*projections[k]:0;
    return [x+normal[0]*shift+i*u[0]+j*v[0],y+normal[1]*shift+i*u[1]+j*v[1]];
   });
   result.push({suffix:'@grid:'+i+':'+j,copy});
  }
  return result;
 }
 if(a.kind!=='radial'&&a.kind!=='spiral')throw Error('未知阵列方式。');
 const count=integer(a.count);
 check(count);
 const center:XY=[number(a.cx),number(a.cy)],turn=number(a.turn)%360;
 const scale=a.kind==='spiral'?number(a.scale):1;
 if(!(scale>0))throw Error('相似递推缩放倍率须大于零。');
 const local=points.map(p=>minus(p,center));
 // Bisect the smallest angular sector containing all noncentral vertices.
 // Its two rays swap under reflection, including across the ±π cut.
 const rays=local.filter(([x,y])=>x||y).map(([x,y])=>Math.atan2(y,x)).sort((a,b)=>a-b);
 let gap=-1,twiceAxis=0;
 for(const [i,angle] of rays.entries()){
  const next=rays[i+1]??rays[0]+2*Math.PI;
  if(next-angle>gap){gap=next-angle;twiceAxis=angle+next;}
 }
 for(let i=0;i<count;i++){
  const ratio=scale**i,mirror=a.mirror&&i%2===1;
  if(!(ratio>0&&Number.isFinite(ratio)))throw Error('第 '+(i+1)+' 步缩放倍率超出数值范围。');
  const angle=(i*turn%360)*Math.PI/180+(mirror?twiceAxis:0);
  const c=ratio*Math.cos(angle),s=ratio*Math.sin(angle);
  const copy=i===0?points:local.map(([x,y]):XY=>{
   if(mirror)y=-y;
   return [center[0]+(c*x-s*y),center[1]+(s*x+c*y)];
  });
  result.push({suffix:'@'+a.kind+':'+i,copy});
 }
 return result;
}

export function arrayMesh(doc:PatternDocument,coords:Record<string,XY>,resolve:Resolve):Mesh{
 const mesh:Mesh={vertices:[],faces:[],faceIds:[],sourceIds:[]};
 if(!doc.faces.length)return mesh;
 const origin=doc.source==='sketch'&&doc.array.kind==='single'?doc.detachedSpiral:undefined;
 if(doc.faces.length>96&&!origin)throw Error('母单元超过 96 个面，请减少面数。');
 // Preserve the source order so that detaching a generated spiral and
 // rebuilding it preserves every index as well as the geometry.
 const used=new Set(doc.faces.flatMap(f=>f.points));
 if(used.size>96&&!origin)throw Error('母单元超过 96 个顶点，请简化草图。');
 const ids=doc.points.map(p=>p.id).filter(id=>used.has(id));
 const lookup=new Map(ids.map((id,i)=>[id,i]));
 if(lookup.size!==ids.length)throw Error('母单元存在重复点标识。');
 for(const id of used)if(!lookup.has(id))throw Error('面引用的点 '+id+' 缺失。');
 const points=ids.map((id):XY=>{
  if(!Object.hasOwn(coords,id)||!valid(coords[id]))throw Error('面引用的点 '+id+' 缺失或坐标无效。');
  return [...coords[id]];
 });
 const rings=doc.faces.map(f=>{
  if(f.points.length<3||f.points.length>24)throw Error('面 '+f.id+' 需要 3 至 24 个点，请分割或补齐轮廓。');
  return f.points.map(id=>lookup.get(id)!);
 });
 const copies=instances(doc,points,resolve);
 const indices=weld(copies.map(c=>c.copy),mesh.vertices);
 // An entire weld class identifies a vertex. Keeping only the first contributor
 // would allow a split seam to transfer a lock to an unrelated copy.
 const members=mesh.vertices.map(()=>[] as string[]);
 indices.forEach((copy,i)=>copy.forEach((index,j)=>members[index].push(ids[j]+copies[i].suffix)));
 mesh.vertexIds=members.map(group=>group.length===1?group[0]:'@w:'+JSON.stringify(group.sort()));
 copies.forEach(({suffix},i)=>rings.forEach((ring,j)=>{
  const face=ring.map(k=>indices[i][k]);
  mesh.faces.push(face);
  mesh.sourceIds.push(doc.faces[j].id);
  mesh.faceIds.push(doc.faces[j].id+suffix);
 }));
 const patch=origin?detachedSource(origin,mesh):undefined;
 if(origin&&!patch&&(used.size>96||doc.faces.length>96))
  throw Error('解除关联后的面环已改变。大螺旋支持移动顶点，请保留原有面环和共边。');
 inspect(mesh,'preview',patch);
 return mesh;
}

type Side={a:number;b:number;owner:number;shared:boolean};
function cuts(e:Side,f:Side,p:XY[]){
 const a=p[e.a],b=p[e.b],c=p[f.a],d=p[f.b];
 const ab=minus(b,a),cd=minus(d,c);
 const h=cross(ab,minus(c,a)),k=cross(ab,minus(d,a));
 const u=cross(cd,minus(a,c)),v=cross(cd,minus(b,c));
 if(h*k<0&&u*v<0)return true;
 function on(i:number,s:Side,height:number){
  if(i===s.a||i===s.b)return false;
  const x=p[s.a],y=p[s.b];
  return Math.abs(height)<=eps*distance(x,y)&&dot(minus(p[i],x),minus(p[i],y))<=0;
 }
 return on(f.a,e,h)||on(f.b,e,k)||on(e.a,f,u)||on(e.b,f,v);
}

/** Crossing-free rings may still be nested. Check chords between common
 * vertices too, e.g. a triangle joining alternate corners of a hexagon. */
function interiors(mesh:Mesh,p:XY[]){
 const polygons=mesh.faces.map(face=>face.map(i=>p[i]));
 const boxes=polygons.map(poly=>[0,1].map(axis=>{
  const values=poly.map(q=>q[axis]);return [Math.min(...values),Math.max(...values)];
 }));
 function inside(i:number,j:number){
  const target=mesh.faces[j];
  const [[x0,x1],[y0,y1]]=boxes[j];
  for(const [a,b] of sides(mesh.faces[i])){
   if(!target.includes(a)){
    const [x,y]=p[a];
    if(x>x0&&x<x1&&y>y0&&y<y1&&materialPointInside(p[a],polygons[j]))return true;
   }else if(target.includes(b)&&target[(target.indexOf(b)+1)%target.length]!==a){
    if(materialPointInside([(p[a][0]+p[b][0])/2,(p[a][1]+p[b][1])/2],polygons[j]))return true;
   }
  }
  return false;
 }
 for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++){
  if(boxes[i].some(([lo,hi],axis)=>hi<=boxes[j][axis][0]||lo>=boxes[j][axis][1]))continue;
  if(inside(i,j)||inside(j,i))throw Error('面 '+mesh.faceIds[i]+' 和 '+mesh.faceIds[j]+' 内部重叠。');
 }
}

function inspect(mesh:Mesh,mode:'preview'|'detach'|'generate',spiral?:SpiralSource){
 const {vertices,faces,faceIds,sourceIds}=mesh;
 if(!faces.length)throw Error('母网还没有闭合面，请先绘制或识别面。');
 if(spiral){
  const size=spiralSize(spiral.arms,spiral.shift,spiral.layers,spiral.subdivide);
  if(vertices.length!==size.vertices||faces.length!==size.faces)throw Error('螺旋母网的点面数量与递推参数不一致。');
 }else if(faces.length>192||vertices.length>192*24)throw Error('母网超过 192 面或顶点数超限。');
 if(faceIds.length!==faces.length||sourceIds.length!==faces.length||new Set(faceIds).size!==faces.length||
    [...faceIds,...sourceIds].some(id=>typeof id!=='string'||!id))
  throw Error('母网面标识重复或来源缺失。');
 const {span,x,y}=extent(vertices);
 const p=vertices.map(([a,b]):XY=>[(a-x)/span,(b-y)/span]);
 if(mode!=='preview')weld([p],[]);
 const edges=new Map<string,Side>(),adjacent=faces.map(()=>[] as number[]);
 const used=new Set<number>();
 for(const [i,ring] of faces.entries()){
  if(ring.length<3||ring.length>24||ring.some(k=>!Number.isInteger(k)||!p[k])||new Set(ring).size!==ring.length)
   throw Error('面 '+faceIds[i]+' 顶点无效、重复或退化，每面需 3 至 24 个不同点。');
  const area=polygonArea(ring.map(k=>p[k]));
  if(Math.abs(area)<=eps*eps||area<0&&mode!=='preview')throw Error('面 '+faceIds[i]+' 面积退化、方向错误或边界交叉。');
  // Only normalize a newly created preview. Keep the first point for
  // face-local settings and for compact grid ranges.
  if(area<0)ring.splice(1,ring.length-1,...ring.slice(1).reverse());
  for(const [a,b] of sides(ring)){
   used.add(a);
   const id=key(a,b),edge=edges.get(id);
   if(!edge){edges.set(id,{a,b,owner:i,shared:false});continue;}
   if(edge.shared||edge.a===a)throw Error('面 '+faceIds[i]+' 与 '+faceIds[edge.owner]+' 接缝重叠或非流形。');
   edge.shared=true;
   adjacent[i].push(edge.owner);adjacent[edge.owner].push(i);
  }
 }
 if(used.size!==vertices.length)throw Error('母网有未被面使用的孤立顶点。');
 // Sweep the longer axis. A legal preview can contain 192 × 24 sides.
 const axis=p.some(([x])=>x===1)?0:1,other=1-axis;
 const list=Array.from(edges.values(),edge=>{
  const a=p[edge.a],b=p[edge.b];
  return {edge,start:Math.min(a[axis],b[axis]),end:Math.max(a[axis],b[axis])+eps,
   low:Math.min(a[other],b[other]),high:Math.max(a[other],b[other])+eps};
 }).sort((a,b)=>a.start-b.start);
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
  const e=list[i],f=list[j];
  if(f.start>e.end)break;
  if(e.high<f.low||f.high<e.low)continue;
  if(cuts(e.edge,f.edge,p))throw Error('面 '+faceIds[e.edge.owner]+' 与 '+faceIds[f.edge.owner]+' 的边交叉或接缝未对齐，请检查 T 接和重叠。');
 }
 interiors(mesh,p);
 const boundary=new Map<number,number>();
 if(mode==='generate'){
  const reached=new Set([0]);
  for(const i of reached)for(const j of adjacent[i])reached.add(j);
  if(reached.size!==faces.length)throw Error('母网未通过共边连通，请检查面 '+faceIds[faces.findIndex((_,i)=>!reached.has(i))]+' 的接缝。');
  for(const {a,b,shared} of edges.values())if(!shared){
   if(boundary.has(a))throw Error('顶点 '+(a+1)+' 的接缝非流形，只能连接一条外环。');
   boundary.set(a,b);
  }
  if(!boundary.size||vertices.length-edges.size+faces.length!==1)throw Error('母网存在孔洞或边界不完整，请检查内环。');
 }
 return {boundary,p};
}

export function validateMesh(mesh:Mesh,spiral?:SpiralSource):void{
 inspect(mesh,'generate',spiral);
}

/** Infer translations only where both opposite chains have identical
 * subdivisions. A bounding box, or just four extreme points, is insufficient. */
export function inferLattice(doc:PatternDocument,coords:Record<string,XY>){
 const mesh=arrayMesh({...doc,array:{...doc.array,kind:'single'}},coords,Number);
 const {boundary,p}=inspect(mesh,'generate');
 const ring:number[]=[];
 let current=Math.min(...boundary.keys());
 for(let i=0;i<boundary.size;i++){
  ring.push(current);
  current=boundary.get(current)!;
 }
 const corners=ring.filter((id,i)=>{
  const a=p[ring[(i+ring.length-1)%ring.length]],b=p[id],c=p[ring[(i+1)%ring.length]];
  return Math.abs(cross(minus(b,a),minus(c,a)))>eps*distance(a,c);
 });
 const error='未找到两组平行且分点对应的完整外边，请手动指定格矢 U 和 V。';
 if(corners.length!==4)throw Error(error);
 const [a,b,,d]=corners;
 const chain=corners.map((start,i)=>{
  const end=corners[(i+1)%4],ids=[start];
  while(ids.at(-1)!==end)ids.push(boundary.get(ids.at(-1)!)!);
  return ids;
 });
 for(let i=0;i<2;i++){
  const first=chain[i],other=chain[i+2].reverse();
  const delta=minus(p[other[0]],p[first[0]]);
  if(first.length!==other.length||first.some((id,j)=>distance(minus(p[other[j]],p[id]),delta)>eps))
   throw Error(error);
 }
 const [ux,uy]=minus(mesh.vertices[b],mesh.vertices[a]);
 const [vx,vy]=minus(mesh.vertices[d],mesh.vertices[a]);
 return {ux,uy,vx,vy};
}

/** Materialize the whole preview, including disconnected islands. Assign new
 * sketch IDs and resolve instance-over-source precedence before removing links. */
export function detachMesh(doc:PatternDocument,mesh:Mesh):PatternDocument{
 const vars=doc.source==='spiral'?evaluateVariables(doc.variables):{};
 const origin=doc.source==='spiral'?spiralSource(doc.spiral,v=>evaluateScalar(v,vars)):undefined;
 if(origin){
  const verified=detachedSource(origin,mesh);
  if(!verified||verified.editedVertices)throw Error('螺旋源稿已更新，请刷新母结构再解除关联。');
  if(mesh.vertices.length+mesh.faces.length-1>4096||mesh.faces.length>4096)
   throw Error('转换成独立点线后超过草稿的对象容量，请减少层数。');
 }else if(mesh.vertices.length>96||mesh.faces.length>96)
  throw Error('解除关联后的草图最多 96 点、96 面，请减少重复次数后再试。');
 inspect(mesh,'detach',origin);
 const next=structuredClone(doc);
 if(origin)next.detachedSpiral=origin;else delete next.detachedSpiral;
 next.source='sketch';
 next.array.kind='single';
 next.points=mesh.vertices.map(([x,y])=>({id:idFor('p'),x,y}));
 next.circles=[];next.constraints=[];next.edges=[];
 next.fold.overrides={};
 for(const k of Object.keys(next.layout))if(/^(point|constraint|tile):/.test(k))delete next.layout[k];
 const seen=new Set<string>();
 next.faces=mesh.faces.map((ring,i)=>{
  const id=idFor('f'),instance=mesh.faceIds[i],source=mesh.sourceIds[i];
  const setting=Object.hasOwn(doc.fold.overrides,instance)?instance:source;
  if(Object.hasOwn(doc.fold.overrides,setting)){
   next.fold.overrides[id]={...doc.fold.overrides[setting]};
   const position=doc.layout['tile:'+setting];
   if(position&&instance===setting)next.layout['tile:'+id]=[...position];
  }
  for(const [a,b] of sides(ring)){
   const edge=key(a,b);
   if(seen.has(edge))continue;
   seen.add(edge);
   next.edges.push({id:idFor('e'),kind:'segment',a:next.points[a].id,b:next.points[b].id});
  }
  return {id,points:ring.map(k=>next.points[k].id)};
 });
 if(next.fold.design)next.fold.design=detachDesign(next.fold.design,mesh,next);
 return next;
}
