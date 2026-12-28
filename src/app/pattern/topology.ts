import ear from 'rabbit-ear';
import {cross, distance, interpolate, interpolateMaterialPoint, pointOnSegment, polygonArea, splitIntersections, sub} from '../../core/geometry';
import {materialPointInside} from '../../core/materialTraceGeometry';
import type {Segment} from '../../core/types';
import {idFor, type Face, type PatternDocument, type XY} from './model';
import {spiralSize} from './spiral';

type Coords=Record<string,XY>;
type Source={segment:Segment;face?:string;edge?:string;line?:string};
const sides=<T>(ring:T[])=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]] as const);
const belongs=(key:string,id:string)=>key===id || key.startsWith(id+'@') && /^(grid:\d+:\d+|(?:radial|spiral):\d+)$/.test(key.slice(id.length+1));

// Use the same relative tolerance as the CP splitter. Translate and normalize
// the active finite drawing so paper units and far-away guides do not alter it.
const span=100, eps=span*1e-8;
function frame(ids:Set<string>,coords:Coords){
 const points=Array.from(ids,id=>coords[id]);
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
 const x=Math.min(...xs),y=Math.min(...ys),size=Math.max(Math.max(...xs)-x,Math.max(...ys)-y);
 if(!(size>0) || !Number.isFinite(size))throw Error('草图只有零长边或坐标范围无效。');
 return {
  local:([a,b]:XY):XY=>[(a-x)/size*span,(b-y)/size*span],
  world:([a,b]:XY):XY=>[x+a/span*size,y+b/span*size],
 };
}

// A concave face may contribute several disconnected intervals. Only keep
// intervals strictly inside it. Coincident sides already belong to the ring.
function chords(a:XY,b:XY,ring:XY[]){
 const delta=sub(b,a),len=distance(a,b),u:XY=[delta[0]/len,delta[1]/len];
 const heights=ring.map(p=>cross(u,sub(p,a)));
 const hits:XY[]=[];
 sides(ring).forEach(([p,q],i)=>{
  const h=heights[i],k=heights[(i+1)%ring.length];
  if(Math.abs(h)<=eps)hits.push(p);
  else if(Math.abs(k)>eps && h*k<0)hits.push(interpolate(p,q,h/(h-k)));
 });
 const axis=Math.abs(u[0])>Math.abs(u[1])?0:1;
 hits.sort((p,q)=>p[axis]-q[axis]);
 const cuts:[XY,XY][]=[];
 for(let i=1;i<hits.length;i++){
  const p=hits[i-1],q=hits[i],m=interpolate(p,q,.5);
  if(distance(p,q)>eps && !sides(ring).some(([a,b])=>pointOnSegment(m,{a,b},eps)) && materialPointInside(m,ring))cuts.push([p,q]);
 }
 return cuts;
}

function arrange(doc:PatternDocument,coords:Coords,withSketch:boolean):PatternDocument{
 const sourceEdges=withSketch?doc.edges:[];
 const used=new Set(doc.faces.flatMap(f=>f.points));
 for(const e of sourceEdges)if(e.kind==='segment'){used.add(e.a); used.add(e.b);}
 if(!used.size)throw Error('请先用线段围成闭合面，构造直线只切分已有面，参考圆不自动离散。');
 const known=new Set(doc.points.map(p=>p.id));
 for(const id of [...used,...sourceEdges.flatMap(e=>[e.a,e.b])]){
  const p=coords[id];
  if(!known.has(id)||!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))throw Error('缺少有效的草图点 '+id+'，请检查坐标与公式。');
 }
 const {local,world}=frame(used,coords), at=(id:string)=>local(coords[id]);
 const sources:Source[]=[];
 function push(a:XY,b:XY,tag:Omit<Source,'segment'>){
  if(distance(a,b)<=eps)throw Error('零长边或过短边 '+(tag.face??tag.edge??tag.line)+'，请调整端点。');
  sources.push({...tag,segment:{id:String(sources.length),a,b,assignment:'F',angle:0}});
 }
 const rings=doc.faces.map(({id,points})=>{
  if(points.length<3||new Set(points).size!==points.length)throw Error('面 '+id+' 需要至少三个不同点，末点不重复起点。');
  const ring=points.map(at),area=polygonArea(ring);
  if(Math.abs(area)<=eps*eps)throw Error('面 '+id+' 自交或退化，请检查点序。');
  if(area<0)ring.reverse();
  for(const [a,b] of sides(ring))push(a,b,{face:id});
  return ring;
 });
 const guides:{id:string;a:XY;b:XY}[]=[];
 for(const e of sourceEdges){
  const a=at(e.a),b=at(e.b);
  if(e.kind==='segment')push(a,b,{edge:e.id});
  else{
   if(!(distance(a,b)>eps))throw Error('构造直线 '+e.id+' 为零长，请调整端点。');
   const same=guides.find(g=>[g.a,g.b].every(p=>Math.abs(cross(sub(b,a),sub(p,a)))<=eps*distance(a,b)));
   if(same)throw Error('构造直线 '+same.id+' 与 '+e.id+' 重复。');
   guides.push({id:e.id,a,b});
   for(const ring of rings)for(const [p,q] of chords(a,b,ring))push(p,q,{line:e.id});
  }
 }
 const {segments,sourceIds}=splitIntersections({
  name:doc.name,paper:{width:span,height:span},segments:sources.map(s=>s.segment)
 },false,interpolateMaterialPoint);
 const vertices:XY[]=[],index=new Map<string,number>();
 const vertex=(p:XY)=>{
  const k=p.join(',');
  if(!index.has(k)){index.set(k,vertices.length);vertices.push(p);}
  return index.get(k)!;
 };
 const edges=segments.map(({a,b})=>[vertex(a),vertex(b)] as [number,number]);
 const label=(e:number)=>sourceIds[e].map(id=>{
  const s=sources[Number(id)];return s.face??s.edge??s.line;
 }).join('、');
 // Each explicit CCW face owns one side of each fragment. A sketch segment
 // coinciding with a side is retained as a source, never a second graph edge.
 const starts=new Map<string,Set<number>>();
 const owners=sourceIds.map((ids,e)=>{
  const sides=new Map<number,string>(), {a,b}=segments[e];
  let drawn=false;
  for(const id of ids){
   const {segment:s,face,edge}=sources[Number(id)];
   if(edge && drawn)throw Error('线段 '+label(e)+' 重复或重叠。');
   if(edge)drawn=true;
   if(!face)continue;
   const forward=(s.b[0]-s.a[0])*(b[0]-a[0])+(s.b[1]-s.a[1])*(b[1]-a[1])>0;
   const start=edges[e][forward?0:1];
   if(sides.has(start))throw Error('面 '+label(e)+' 边界重复或重叠，请检查共边方向。');
   const seen=starts.get(face)??new Set<number>();
   if(seen.has(start))throw Error('面 '+face+' 自交或折返，请检查点序。');
   seen.add(start);starts.set(face,seen);sides.set(start,face);
  }
  return sides;
 });
 const {faces_vertices:cells,faces_edges:bounds}=ear.graph.makePlanarFaces({vertices_coords:vertices,edges_vertices:edges});
 const uses=edges.map(()=>[] as number[]);
 bounds.forEach((row,f)=>row.forEach(e=>uses[e].push(f)));
 const degree=vertices.map(()=>0);
 for(const [e,row] of uses.entries()){
  if(!row.length || row[0]===row[1])throw Error('线段 '+label(e)+' 有悬边或未闭合，请补齐轮廓或移除该线段。');
  if(row.length>2)throw Error('边 '+label(e)+' 非流形，超过两个面共边。');
  if(row.length===1)for(const v of edges[e])degree[v]++;
 }
 const pinch=degree.findIndex(d=>d!==0 && d!==2);
 if(pinch>=0)throw Error('点 '+world(vertices[pinch]).join(', ')+' 处非流形，请检查仅一点相接的面。');
 for(const [i,cell] of cells.entries()){
  if(new Set(cell).size!==cell.length||cell.length<3)throw Error('面环 '+(i+1)+' 有悬边、自交或孔洞。');
  if(cell.length>24)throw Error('面环 '+(i+1)+' 超过 24 个点，请继续分割或简化轮廓。');
 }
 if(!cells.length)throw Error('未识别到闭合面，请检查草图线段。');
 if(cells.length>96||vertices.length>96){
  const base=doc.source==='sketch'&&doc.array.kind==='single'?doc.detachedSpiral:undefined;
  if(!base)throw Error('识别后母网超过 96 点或 96 面，请简化草图。');
  const size=spiralSize(base.arms,base.shift,base.layers,base.subdivide);
  if(cells.length!==size.faces||vertices.length!==size.vertices)
   throw Error('此操作会改变大螺旋的原面环，请先保留共边或减少层数。');
 }

 // Distinct components can be independent islands, but nested contours
 // cannot be represented by a single ring. Never publish a filled hole.
 const groups=components(bounds.map(row=>row.flatMap(e=>uses[e])));
 if(groups.length>1){
  for(const group of groups){
   const p=vertices[cells[group[0]][0]];
   for(const [i,cell] of cells.entries())if(!group.includes(i)&&materialPointInside(p,cell.map(v=>vertices[v])))
    throw Error('面环 '+(i+1)+' 内存在孔洞或嵌套轮廓，不能用单环无损表达。');
  }
 }

 // Flood through cuts, never through original boundaries. This also assigns
 // interior cells with no original side to the correct parent and its overrides.
 const parents:(string|undefined)[]=[];
 for(const group of components(bounds.map(row=>row.flatMap(e=>owners[e].size?[]:uses[e])))){
  const labels=new Set<string|undefined>();
  for(const f of group)bounds[f].forEach((e,i)=>{
   if(owners[e].size)labels.add(owners[e].get(cells[f][i]));
  });
  if(labels.size>1)throw Error('原面 '+[...labels].filter(Boolean).join('、')+' 交叉或重叠，无法确认切分归属。');
  const parent=[...labels][0];
  if(!parent&&!withSketch)throw Error('原面之间存在孔洞，不能自动填充，请检查面环 '+(group[0]+1)+'。');
  for(const f of group)parents[f]=parent;
 }

 const points=[...doc.points];
 const candidates=points.filter(p=>Array.isArray(coords[p.id])&&coords[p.id].every(Number.isFinite)).map(p=>({id:p.id,pos:at(p.id)}));
 const ids=vertices.map(v=>{
  const nearby=candidates.filter(p=>distance(p.pos,v)<=eps);
  const active=nearby.filter(p=>used.has(p.id));
  const matches=active.length?active:nearby;
  if(matches.length>1)throw Error('点 '+matches.map(p=>p.id).join('、')+' 重合，无法无损合并引用，请共用同一顶点。');
  if(matches.length)return matches[0].id;
  const [x,y]=world(v),id=idFor('point');
  points.push({id,x,y});
  return id;
 });
 if(new Set(ids).size!==ids.length)throw Error('多个交点过近，无法无损区分顶点。');
 const overrides={...doc.fold.overrides},faces:Face[]=[],layout={...doc.layout};
 const localFaces=Object.keys(doc.fold.design?.faces??{});
 function append(i:number,parent?:Face,first=false){
  const id=first&&parent?parent.id:idFor('face');
  const ring=cells[i].map(v=>ids[v]);
  const start=parent?Math.max(0,ring.indexOf(parent.points[0])):0;
  faces.push({id,points:[...ring.slice(start),...ring.slice(0,start)]});
  if(parent&&!first)for(const [key,value] of Object.entries(doc.fold.overrides)){
   if(belongs(key,parent.id))overrides[id+key.slice(parent.id.length)]={...value};
  }
 }
 doc.faces.forEach((face,f)=>{
  const children=cells.flatMap((_,i)=>parents[i]===face.id?[i]:[]);
  const area=polygonArea(rings[f]);
  const covered=children.reduce((sum,i)=>sum+polygonArea(cells[i].map(v=>vertices[v])),0);
  if(!children.length||Math.abs(area-covered)>area*1e-8)throw Error('无法完整保留面 '+face.id+' 的面积，请检查重叠和退化边。');
  if(!withSketch&&children.length!==1)throw Error('面 '+face.id+' 与其他面交叉或重叠。');
  // A hard local lock belongs to the unsplit face. Retire its identity, but
  // keep legacy tile inheritance and the first child's layout as before.
  const splitLock=children.length>1&&localFaces.some(id=>belongs(id,face.id));
  const first=faces.length;
  children.forEach((i,j)=>append(i,face,j===0&&!splitLock));
  if(splitLock)for(const key of Object.keys(doc.fold.overrides))if(belongs(key,face.id)){
   delete overrides[key];
   if(layout['tile:'+key]){
    layout['tile:'+faces[first].id+key.slice(face.id.length)]=layout['tile:'+key];
    delete layout['tile:'+key];
   }
  }
 });
 cells.forEach((_,i)=>{if(!parents[i])append(i);});
 return {...doc,points,faces,layout,fold:{...doc.fold,overrides}};
}

function components(neighbors:number[][]){
 const visited=new Set<number>(),result:number[][]=[];
 for(let i=0;i<neighbors.length;i++){
  if(visited.has(i))continue;
  const group=[i];visited.add(i);
  for(const j of group)for(const k of neighbors[j])if(!visited.has(k)){visited.add(k);group.push(k);}
  result.push(group);
 }
 return result;
}

/** Validate explicit rings without promoting temporary construction geometry. */
export function validateFaces(doc:PatternDocument,coords:Coords):PatternDocument{
 return doc.faces.length?arrange(doc,coords,false):doc;
}

export function addFace(doc:PatternDocument,pointIds:string[],coords:Coords):PatternDocument{
 return validateFaces({...doc,faces:[...doc.faces,{id:idFor('face'),points:[...pointIds]}]},coords);
}

export function recognizeFaces(doc:PatternDocument,coords:Coords):PatternDocument{
 const checked=validateFaces(doc,coords);
 if(checked.faces.length&&!doc.edges.length)return checked;
 return arrange(checked,coords,true);
}

/** Deletion is atomic. Selection of a vertex never implies its incident
 * geometry or constraints, and deletion of a face never consumes its sketch. */
export function deleteSelection(doc:PatternDocument,selection:string[]):PatternDocument{
 const remove=new Set(selection);
 const keep=({id}:{id:string})=>!remove.has(id);
 const points=doc.points.filter(keep),edges=doc.edges.filter(keep),faces=doc.faces.filter(keep);
 const circles=doc.circles.filter(keep),constraints=doc.constraints.filter(keep);
 for(const p of doc.points)if(remove.has(p.id)){
  if(p.locked)throw Error('点 '+p.id+' 已锁定，请先解除锁定。');
  if(typeof p.x==='string'||typeof p.y==='string')throw Error('点 '+p.id+' 由公式驱动，请先解除关联。');
 }
 function check(id:string,refs:string[]){
  const p=refs.find(v=>remove.has(v));
  if(p)throw Error('点 '+p+' 仍被 '+id+' 引用，请先删除引用或一并选中。');
 }
 for(const e of edges)check(e.id,[e.a,e.b]);
 for(const c of circles)check(c.id,[c.center,c.through]);
 for(const item of [...faces,...constraints])check(item.id,item.points);
 const pair=(a:string,b:string)=>JSON.stringify(a<b?[a,b]:[b,a]);
 const boundaries=new Map(faces.flatMap(f=>sides(f.points).map(([a,b])=>[pair(a,b),f.id] as const)));
 for(const e of doc.edges)if(remove.has(e.id)&&e.kind==='segment'){
  const owner=boundaries.get(pair(e.a,e.b));
  if(owner)throw Error('线段 '+e.id+' 仍为面 '+owner+' 的边，请先删除对应面或一并选中。');
 }
 const layout={...doc.layout},overrides={...doc.fold.overrides};
 for(const p of doc.points)if(remove.has(p.id))delete layout['point:'+p.id];
 for(const c of doc.constraints)if(remove.has(c.id))delete layout['constraint:'+c.id];
 for(const f of doc.faces)if(remove.has(f.id)){
  for(const key of Object.keys(overrides))if(belongs(key,f.id)){
   delete overrides[key]; delete layout['tile:'+key];
  }
 }
 return {...doc,points,edges,circles,faces,constraints,layout,fold:{...doc.fold,overrides}};
}
