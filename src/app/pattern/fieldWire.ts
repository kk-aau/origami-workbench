import type {TessParams,XY} from '../tessellationParameters';
import type {TessGraph,TessResponse,TessResult} from '../tessellation';
import type {Doc} from '../../core/types';
import {polygonArea} from '../../core/polygonArea';
import {validateMesh} from './array';
import {bandEdges} from './fieldCommands';
import type {FieldInfo,FieldOrigin,FieldWire} from './fieldTypes';
import type {SpiralSource} from './spiral';

type FieldParams=Extract<TessParams,{family:'custom'}>&{customOutput:'field';design:FieldWire};
type Row=Record<string,unknown>;
const record=(value:unknown):value is Row=>!!value&&typeof value==='object'&&!Array.isArray(value);
const only=(v:unknown,keys:string[]):v is Row=>record(v)&&Object.keys(v).every(k=>keys.includes(k));
const between=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const index=(n:unknown,count:number):n is number=>between(n,0,count-1)&&Number.isInteger(n);
const edgeKey=(a:number,b:number)=>a<b?a+'/'+b:b+'/'+a;
const bandWidth=(n:unknown)=>between(n,.05,.90)&&n>.05;
const over=(v:unknown)=>v==='horizontal'||v==='vertical';

export function hasFieldMarker(value:unknown){
  return record(value)&&(value.customOutput==='field'||Object.hasOwn(value,'design'));
}

/** The ordered mother mesh has already passed the single-sheet validator. */
function motherTopology(faces:number[][]){
  const edges=new Set<string>(),shared=new Set<string>(),boundary=new Set<number>();
  const degree=new Map<number,number>();
  for(const f of faces)for(const [i,a] of f.entries()){
    const b=f[(i+1)%f.length],id=edgeKey(a,b);
    if(edges.has(id))shared.add(id);
    else{
      edges.add(id);
      for(const v of [a,b])degree.set(v,(degree.get(v)??0)+1);
    }
  }
  for(const f of faces)for(const [i,a] of f.entries()){
    const b=f[(i+1)%f.length];
    if(!shared.has(edgeKey(a,b))){boundary.add(a);boundary.add(b);}
  }
  const interior=new Set([...degree.keys()].filter(v=>!boundary.has(v)));
  return {edges,shared,degree,interior};
}

function validRules(p:FieldParams){
  const d=p.design;
  if(!only(d,['kind','width','faces','edges','over','handed','anchor'])||
    !['local','radial','grid'].includes(d.kind)||!over(d.over)||d.handed!==1&&d.handed!==-1||
    !bandWidth(d.width)||!Array.isArray(d.faces)||!Array.isArray(d.edges))return false;
  const local=d.kind==='local',grid=d.kind==='grid';
  if(local?!between(p.angle,-80,80)||!between(p.scale,.1,.85):
    !between(p.angle,60,78)||!between(p.scale,.4,.65))return false;
  if(!local&&d.faces.length||grid&&p.spiralSource||
    d.kind==='radial'&&(d.edges.length||!p.spiralSource||p.spiralSource.editedVertices))return false;
  const {edges,shared,degree,interior}=motherTopology(p.faces);
  if(Object.hasOwn(d,'anchor')&&(!grid||!index(d.anchor,p.vertices.length)||!interior.has(d.anchor)||degree.get(d.anchor)!==4))return false;
  const targets=local?shared:edges;
  if(d.faces.length>p.faces.length||d.edges.length>targets.size)return false;
  const seen=new Set<number>();
  for(const rule of d.faces){
    if(!only(rule,['face','angle','scale'])||!index(rule.face,p.faces.length)||seen.has(rule.face)||
       !Object.hasOwn(rule,'angle')&&!Object.hasOwn(rule,'scale')||
       Object.hasOwn(rule,'angle')&&!between(rule.angle,-80,80)||
       Object.hasOwn(rule,'scale')&&!between(rule.scale,.1,.85))return false;
    seen.add(rule.face);
  }
  for(const rule of d.edges){
    if(!only(rule,['a','b','width'])||!index(rule.a,p.vertices.length)||!index(rule.b,p.vertices.length)||
       !targets.delete(edgeKey(rule.a,rule.b))||
       !(local?between(rule.width,0,10)&&rule.width>0:bandWidth(rule.width)))return false;
  }
  return true;
}

/** No defaults, transforms, clipping, lattice expansion or positional rebinding.
 * Only the independently reconstructed spiral can exceed the free sketch cap. */
export function readFieldParams(raw:Row,spiral?:SpiralSource):FieldParams|null{
  if(!only(raw,['family','vertices','faces','repeatX','repeatY','angle','scale','customOutput','design','spiralSource'])||
     raw.family!=='custom'||raw.customOutput!=='field'||raw.repeatX!==1||raw.repeatY!==1||
     !Array.isArray(raw.vertices)||!Array.isArray(raw.faces)||
     !spiral&&(raw.vertices.length>96||raw.faces.length>96))return null;
  for(const p of raw.vertices)if(!Array.isArray(p)||p.length!==2||!between(p[0],-10,10)||!between(p[1],-10,10))return null;
  for(const f of raw.faces)if(!Array.isArray(f)||f.length<3||f.length>24)return null;
  const faces=raw.faces as number[][],faceIds=faces.map((_,i)=>String(i+1));
  try{
    validateMesh({vertices:raw.vertices as XY[],faces,faceIds,sourceIds:faceIds},spiral);
    return validRules(raw as FieldParams)?structuredClone(raw as FieldParams):null;
  }catch{return null;}
}

/** The ordinary FOLD importer intentionally discards faces. Check incidence
 * before importing: the solver and provenance panel use the same face IDs. */
function graphTopology(g:TessGraph,mother:boolean){
  const {vertices_coords:points,faces_vertices:faces,edges_vertices:edges,edges_assignment:roles}=g;
  const angles=(g as TessGraph&{edges_foldAngle?:unknown[]}).edges_foldAngle;
  if(!Array.isArray(points)||!Array.isArray(faces)||!Array.isArray(edges)||!Array.isArray(roles)||
     edges.length!==roles.length||(!mother&&(!Array.isArray(angles)||angles.length!==edges.length))||
     !faces.length||points.length>3000||edges.length>6000||points.length-edges.length+faces.length!==1||
     g.faces_holes!==undefined)return null;
  for(const p of points)if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return null;
  const owners=new Map<string,number[]>(),boundary=new Set<number>(),vertices=new Set<number>(),directed=new Set<string>();
  for(const [i,f] of faces.entries()){
    if(!Array.isArray(f)||f.length<3||f.length>points.length||new Set(f).size!==f.length||
       f.some(v=>!index(v,points.length)))return null;
    const area=polygonArea(f.map(v=>points[v]));
    if(!area||!Number.isFinite(area))return null;
    for(const [j,a] of f.entries()){
      const b=f[(j+1)%f.length],key=edgeKey(a,b),adj=owners.get(key)??[];
      const half=area>0?a+'/'+b:b+'/'+a;
      if(directed.has(half))return null;
      directed.add(half);
      adj.push(i);
      owners.set(key,adj);
      vertices.add(a);
    }
  }
  if(owners.size!==edges.length||vertices.size!==points.length)return null;
  const consumed=new Set<string>();
  for(const [i,e] of edges.entries()){
    if(!Array.isArray(e)||e.length!==2||!index(e[0],points.length)||!index(e[1],points.length))return null;
    const id=edgeKey(...e),adj=owners.get(id),role=roles[i];
    if(!adj||consumed.has(id))return null;
    consumed.add(id);
    if(adj.length===1){
      if(role!=='B')return null;
      boundary.add(e[0]);boundary.add(e[1]);
    }else if(mother?role!=='F':role!=='M'&&role!=='V')return null;
    if(!mother&&angles![i]!==(role==='B'?null:role==='M'?-180:180))return null;
  }
  return {owners,interior:points.length-boundary.size};
}

const lengthBetween=([x,y]:XY,[u,v]:XY)=>Math.hypot(x-u,y-v);
const midpoint=([x,y]:XY,[u,v]:XY):XY=>[(x+u)/2,(y+v)/2];
const mean=(points:XY[]):XY=>[0,1].map(k=>points.reduce((s,q)=>s+q[k],0)/points.length) as XY;

/** Recover the corner correspondence from a similarity, independent of CP
 * vertex numbering, ring start and winding. In a spiral the midpoint of the
 * long diagonal turns with its arm. The residual spin is in the nearest
 * half-sector; the reported twist is measured in that moving frame. */
function matchCorners(p:FieldParams,cp:TessGraph,face:number,ring:number[],actual:{angle:number;scale:number}){
  const mother=p.faces[face],points=mother.map(v=>p.vertices[v]);
  const radial=p.design.kind==='radial',n=ring.length;
  if(mother.length!==n||radial&&n!==4||Math.abs(actual.angle)>=90||actual.scale>=1)return;
  const center=radial?midpoint(points[0],points[2]):mean(points);
  const span=Math.max(...points.map(q=>lengthBetween(center,q)));
  const eps=1e-8*span+64*Number.EPSILON*Math.max(1,...points.flat().map(Math.abs));
  for(const step of [1,-1])for(let start=0;start<n;start++){
    const ordered=ring.map((_,j)=>ring[(start+step*j+n)%n]);
    const poly=ordered.map(v=>cp.vertices_coords[v]);
    const c=radial?midpoint(poly[0],poly[2]):mean(poly);
    let angle=actual.angle*Math.PI/180;
    if(radial){
      const half=Math.PI/p.spiralSource!.arms;
      const spin=Math.atan2(c[1],c[0])-Math.atan2(center[1],center[0]);
      if(Math.abs(Math.hypot(...center)-Math.hypot(...c))>eps||Math.cos(spin-half)<=Math.cos(half))continue;
      angle+=spin;
    }
    const u=Math.cos(angle)*actual.scale,v=Math.sin(angle)*actual.scale;
    if(points.every(([x,y],j)=>{
      const dx=x-center[0],dy=y-center[1];
      return lengthBetween([c[0]+u*dx-v*dy,c[1]+v*dx+u*dy],poly[j])<=eps;
    }))return ordered;
  }
}

/** Resolve each crease corner to its original site. Shared corners form
 * crossings; pairs of corresponding sides define the real connector width. */
function twistOrigins(info:FieldInfo,p:FieldParams,cp:TessGraph,owners:Map<string,number[]>){
  const radial=info.kind==='radial',actual=info.actualFaces!,origins=info.origins;
  const sites=new Map<number,number>(),uses=new Map<number,number>();
  const sides=new Map<string,XY[]>(),crossings=new Set<number>();
  for(const [i,o] of origins.entries())if(o[0]==='face'){
    const f=o[1],source=p.faces[f],rule=actual[f];
    if(!rule)return false;
    const corners=matchCorners(p,cp,f,cp.faces_vertices[i],rule);
    if(!corners)return false;
    for(const [j,a] of corners.entries()){
      const k=(j+1)%corners.length,b=corners[k],u=source[j],v=source[k],key=edgeKey(u,v);
      if(sites.has(a))return false;
      sites.set(a,u);
      uses.set(u,(uses.get(u)??0)+1);
      const adj=owners.get(edgeKey(a,b))!.find(g=>g!==i);
      if(adj===undefined||p.faces.length===1)continue;
      const neighbor=origins[adj];
      if(neighbor[0]!=='edge'||edgeKey(neighbor[1],neighbor[2])!==key)return false;
      const points=sides.get(key)??[];
      points.push(midpoint(cp.vertices_coords[a],cp.vertices_coords[b]));
      sides.set(key,points);
    }
  }
  if(!radial){
    for(const {a,b,width} of info.actualEdges!){
      const pair=sides.get(edgeKey(a,b));
      if(pair?.length!==2||Math.abs(lengthBetween(pair[0],pair[1])-width*lengthBetween(p.vertices[a],p.vertices[b]))>
        1e-8*lengthBetween(p.vertices[a],p.vertices[b])+1e-12)return false;
    }
  }
  const caps=new Set<number>();
  for(const [i,o] of origins.entries()){
    const ring=cp.faces_vertices[i];
    if(o[0]==='edge'){
      if(ring.length!==4||!sides.has(edgeKey(o[1],o[2])))return false;
    }else if(o[0]==='vertex'){
      const links=ring.map(v=>sites.get(v)).filter(v=>v!==undefined);
      if(links.length!==uses.get(o[1])||links.some(v=>v!==o[1]))return false;
      crossings.add(o[1]);
    }else if(o[0]==='cap')caps.add(i);
  }
  if(!radial)return true;
  // The first and last exposed tips have just one incident full kite.
  // The remaining shared sites must each own exactly one crossing.
  for(const [v,n] of uses)if(crossings.has(v)!==(n>1))return false;
  if(!caps.size)return false;
  const region=new Set([Math.min(...caps)]);
  for(const i of region){
    const ring=cp.faces_vertices[i];
    for(const [j,a] of ring.entries()){
      const [u,v]=owners.get(edgeKey(a,ring[(j+1)%ring.length]))!;
      const next=u===i?v:u;
      if(next===undefined)return false;
      if(caps.has(next))region.add(next);
      else if(origins[next][0]!=='edge')return false;
    }
  }
  return region.size===caps.size;
}

/** The solver takes the grid direction closest to screen horizontal.
 * At 45 degrees the positive diagonal is horizontal. The upper-left
 * corner and first inner crossing minimize x+y in that coordinate frame. */
function gridFrame(p:FieldParams){
  let x=0,y=0,length=0;
  for(const f of p.faces)for(const [i,a] of f.entries()){
    const [u,v]=p.vertices[a],[s,t]=p.vertices[f[(i+1)%f.length]];
    const size=Math.hypot(s-u,t-v);
    if(size>length){length=size;x=(s-u)/size;y=(t-v)/size;}
  }
  const delta=Math.abs(y)-Math.abs(x);
  if(delta>1e-12||Math.abs(delta)<=1e-12&&x*y<0)[x,y]=[-y,x];
  if(x<0)[x,y]=[-x,-y];
  const project=([u,v]:XY):XY=>[u*x+v*y,v*x-u*y];
  const points=p.vertices.map(project);
  const rank=(i:number)=>points[i][0]+points[i][1];
  const first=(ids:number[])=>ids.reduce((a,b)=>rank(a)<rank(b)?a:b);
  return {points,project,first};
}

/** The upper band stays narrow and the lower one opens out. A minimum
 * over both ends would preserve widths while silently swapping the weave. */
function gridWidths(info:FieldInfo,p:FieldParams,cp:TessGraph,owners:Map<string,number[]>){
  const edges=info.actualEdges!,widths=new Map<string,number>();
  const mesh={vertices:p.vertices,faces:p.faces,faceIds:[],sourceIds:[]};
  for(const rule of p.design.edges){
    for(const {a,b} of bandEdges(mesh,rule.a,rule.b)){
      const id=edgeKey(a,b);
      if(widths.has(id)&&widths.get(id)!==rule.width)return false;
      widths.set(id,rule.width);
    }
  }
  let pitch=Infinity,span=0;
  for(const {a,b,width} of edges){
    const key=edgeKey(a,b),wanted=widths.get(key)??p.design.width;
    if(Math.abs(width-wanted)>1e-12)return false;
    widths.set(key,width);
    const length=lengthBetween(p.vertices[a],p.vertices[b]);
    pitch=Math.min(pitch,length);span=Math.max(span,length);
  }
  const {points,project,first}=gridFrame(p);
  if(info.origins[info.root][1]!==first(points.map((_,i)=>i)))return false;
  const anchor=p.design.anchor??first(info.crossings!.map(c=>c.vertex));
  const phase=new Map<number,boolean>([[anchor,p.design.over==='vertical']]);
  const adjacent=points.map(()=>new Set<number>());
  for(const {a,b} of edges){adjacent[a].add(b);adjacent[b].add(a);}
  for(const [v,vertical] of phase)for(const w of adjacent[v]){
    if(phase.get(w)===vertical)return false;
    phase.set(w,!vertical);
  }
  if(phase.size!==points.length||info.crossings!.some(c=>phase.get(c.vertex)!==(c.over==='vertical')))return false;
  const projected=cp.vertices_coords.map(project);
  const roles=new Map(cp.edges_vertices.map(([a,b],i)=>[edgeKey(a,b),cp.edges_assignment[i]]));
  for(const [i,o] of info.origins.entries())if(o[0]==='edge'){
    const ring=cp.faces_vertices[i],ends=new Set<number>();
    const u=points[o[1]],v=points[o[2]],width=widths.get(edgeKey(o[1],o[2]));
    const vertical=Math.abs(u[1]-v[1])>Math.abs(u[0]-v[0]);
    if(width===undefined)return false;
    for(const [j,a] of ring.entries()){
      const b=ring[(j+1)%ring.length],id=edgeKey(a,b),adj=owners.get(id)!.find(k=>k!==i);
      if(adj===undefined)continue;
      const neighbor=info.origins[adj];
      if(neighbor[0]!=='vertex')continue;
      const site=neighbor[1],narrow=phase.get(site)===vertical;
      const dx=Math.abs(projected[a][0]-projected[b][0]),dy=Math.abs(projected[a][1]-projected[b][1]);
      const across=vertical?dx:dy,along=vertical?dy:dx;
      if(along>1e-7*span||roles.get(id)!==(narrow?'V':'M'))return false;
      if(narrow?Math.abs(across-pitch*width)>1e-7*span:across<=pitch*width)return false;
      ends.add(site);
    }
    if(!ends.has(o[1])||!ends.has(o[2]))return false;
  }
  return true;
}

function validOrigins(info:FieldInfo,p:FieldParams,cp:TessGraph,owners:Map<string,number[]>){
  const {kind,origins}=info,{edges,shared,interior}=motherTopology(p.faces);
  const usedFaces=new Set<number>(),usedEdges=new Set<string>(),usedVertices=new Set<number>();
  const edgeSet=kind==='local'?shared:edges;
  for(const origin of origins){
    if(!Array.isArray(origin))return false;
    const [,a,b]=origin;
    switch(origin[0]){
      case 'face':
        if(origin.length!==2||!index(a,p.faces.length)||usedFaces.has(a))return false;
        usedFaces.add(a);break;
      case 'edge':
        if(origin.length!==3||!index(a,p.vertices.length)||!index(b,p.vertices.length)||
           !edgeSet.has(edgeKey(a,b))||usedEdges.has(edgeKey(a,b)))return false;
        usedEdges.add(edgeKey(a,b));break;
      case 'vertex':
        if(origin.length!==2||!index(a,p.vertices.length)||kind==='local'&&!interior.has(a)||usedVertices.has(a))return false;
        usedVertices.add(a);break;
      case 'cap':
        if(origin.length!==1||kind==='grid'||kind==='local'&&p.faces.length!==1)return false;
        break;
      default:return false;
    }
  }
  if(origins[info.root][0]!== (kind==='local'?'face':'vertex'))return false;
  if(kind!=='grid'&&!twistOrigins(info,p,cp,owners))return false;
  if(kind==='radial')return !!usedFaces.size&&!!info.actualFaces&&
    info.actualFaces.every((row,i)=>(row!==null)===usedFaces.has(i));
  if(usedFaces.size!==p.faces.length||usedEdges.size!==edgeSet.size||
     usedVertices.size!==(kind==='local'?interior.size:p.vertices.length))return false;
  if(kind==='grid'){
    if(!gridWidths(info,p,cp,owners))return false;
    // A rotation of all labels is an automorphism of a square grid.
    // Opposite sides of a band may be wider than their neighbours, but
    // consecutive crossings still advance along the original row/column.
    const centers:XY[]=[];
    for(const [i,label] of origins.entries())if(label[0]==='vertex'){
      const f=cp.faces_vertices[i];
      const mean=(k:number)=>f.reduce((s,v)=>s+cp.vertices_coords[v][k],0)/f.length;
      centers[label[1]]=[mean(0),mean(1)];
    }
    for(const f of p.faces)for(const [i,a] of f.entries()){
      const b=f[(i+1)%f.length],u=p.vertices[a],v=p.vertices[b],x=centers[a],y=centers[b];
      if((v[0]-u[0])*(y[0]-x[0])+(v[1]-u[1])*(y[1]-x[1])<=0)return false;
    }
  }
  // Swapping two in-range labels is still a false mapping. Each strip
  // borders only its incident mother cells and its two endpoints.
  function joins(strip:FieldOrigin,neighbor:FieldOrigin){
    if(strip[0]!=='edge')return false;
    const [,a,b]=strip;
    if(neighbor[0]==='vertex')return neighbor[1]===a||neighbor[1]===b;
    if(neighbor[0]!=='face')return false;
    const f=p.faces[neighbor[1]];
    return f.some((v,i)=>edgeKey(v,f[(i+1)%f.length])===edgeKey(a,b));
  }
  for(const [i,j] of owners.values())if(j!==undefined&&p.faces.length>1&&
    !joins(origins[i],origins[j])&&!joins(origins[j],origins[i]))return false;
  return true;
}

function actualRules(info:FieldInfo,p:FieldParams){
  const {kind,actualFaces:faces,actualEdges:edges,crossings,grid}=info;
  const {interior,edges:all,shared}=motherTopology(p.faces);
  if(kind!=='grid'){
    if(!Array.isArray(faces)||faces.length!==p.faces.length)return false;
    for(const [i,f] of faces.entries()){
      if(kind==='radial'){
        // readSpiralSource certified the exact ring order. Exclude the
        // outer paper, inner transition, triangles and centre from twists.
        const {arms,layers}=p.spiralSource!,row=Math.floor(i/arms);
        if(row===0||row>=layers-1){if(f!==null)return false;continue;}
        if(!f||Math.abs(f.angle-(-1)**row*p.design.handed*p.angle)>1e-8||Math.abs(f.scale-p.scale)>1e-8)return false;
      }
      if(!only(f,['angle','scale'])||!Number.isFinite(f.angle)||!Number.isFinite(f.scale)||!(f.scale>0))return false;
    }
    for(const rule of p.design.faces){
      const f=faces[rule.face];
      if(!f||rule.angle!==undefined&&Math.abs(rule.angle-f.angle)>1e-8||
        rule.scale!==undefined&&Math.abs(rule.scale-f.scale)>1e-8)return false;
    }
    if(kind==='local'&&faces.length===1){
      const sole=faces[0]!,rule=p.design.faces[0];
      if(Math.abs(sole.angle-(rule?.angle??p.angle))>1e-8||Math.abs(sole.scale-(rule?.scale??p.scale))>1e-8)return false;
    }
  }
  if(kind!=='radial'){
    const targets=kind==='local'?shared:all;
    if(!Array.isArray(edges)||edges.length!==targets.size)return false;
    const locked=new Map(p.design.edges.map(e=>[edgeKey(e.a,e.b),e.width]));
    for(const e of edges){
      if(!only(e,['a','b','width'])||!index(e.a,p.vertices.length)||!index(e.b,p.vertices.length)||
        !Number.isFinite(e.width)||e.width<=0||kind==='grid'&&!bandWidth(e.width))return false;
      const id=edgeKey(e.a,e.b),width=locked.get(id);
      if(!targets.delete(id)||width!==undefined&&Math.abs(e.width-width)>1e-8)return false;
    }
  }
  if(kind==='grid'){
    if(!only(grid,['rows','columns'])||!Number.isInteger(grid.rows)||!Number.isInteger(grid.columns)||
      grid.rows<2||grid.columns<2||grid.rows*grid.columns!==p.faces.length||
      (grid.rows-1)*(grid.columns-1)!==interior.size||!Array.isArray(crossings)||crossings.length!==interior.size)return false;
    for(const item of crossings){
      if(!only(item,['vertex','over'])||!interior.delete(item.vertex)||!over(item.over))return false;
    }
  }
  return true;
}

export function fieldResponseMatches(response:TessResponse,params:TessParams){
  if(params.family!=='custom'||params.customOutput!=='field'||!params.design)return false;
  const p=params as FieldParams;
  const {stats,fold,mother,source}=response,info=source.design;
  if(source.output!=='field'||response.dual||response.preview||!mother||!info||info.kind!==p.design.kind||
    source.algorithm!=='mother-mesh/'+info.kind||source.version!==1||
    !only(source,['name','license','algorithm','version','output','design'])||!record(fold)||
    !Array.isArray(info.origins)||info.origins.length!==stats.faces||!index(info.root,stats.faces))return false;
  const keys=info.kind==='grid'?['actualEdges','grid','crossings']:info.kind==='local'?['actualFaces','actualEdges']:['actualFaces'];
  if(!only(info,['kind','origins','root',...keys]))return false;
  const cp=fold as TessGraph;
  const topology=graphTopology(cp,false);
  if(!topology||!graphTopology(mother,true)||stats.faces!==cp.faces_vertices.length||
     stats.tiles!==p.faces.length||stats.vertices!==cp.vertices_coords.length||stats.edges!==cp.edges_vertices.length||
     !actualRules(info,p)||!validOrigins(info,p,cp,topology.owners))return false;
  const {geometry,local,lff}=stats.checks;
  const {interior}=topology;
  if(geometry?.status!=='passed'||local?.interiorVertices!==interior||
    local.status!==(interior?'passed':'not_applicable')||!lff||lff.interiorVertices!==interior||
    ![lff.graphVertices,lff.graphEdges,lff.constraintVertices,lff.edgeTypes,lff.assignmentViolations,lff.unassignedConstraints].every(Array.isArray)||
    lff.assignmentViolations.length||lff.unassignedConstraints.length)return false;
  if(lff.status==='not_applicable')return interior?
    lff.reason==='non_four_valent_vertices'||lff.reason==='ambiguous_or_nonflat_stars':lff.reason==='no_interior_vertices';
  return lff.status==='passed'&&lff.checkedVertices===interior&&lff.graphVertices.length===stats.edges&&
    lff.graphEdges.length===2*interior&&lff.edgeTypes.length===2*interior&&lff.constraintVertices.length===2*interior;
}

// Retain only a fresh candidate's exact binding. Stored drafts regenerate
// it. An edited drawing and a similarly edited FOLD cannot endorse each other.
const initial=new WeakMap<TessResult,{key:string;snapshot:string}>();
function snapshot(r:TessResult){
  return JSON.stringify([r.source,r.stats,r.fold,r.mother,r.preview,r.dual,r.doc,r.motherDoc]);
}
export function rememberFieldResult(result:TessResult,key:string){
  initial.set(result,{key,snapshot:snapshot(result)});
}
export function fieldResultCurrent(result:TessResult,key:string,doc:Doc=result.doc){
  const saved=initial.get(result);
  try{
    return !!saved&&saved.key===key&&saved.snapshot===snapshot(result)&&
      (doc===result.doc||JSON.stringify(doc)===JSON.stringify(result.doc));
  }catch{return false;}
}
export function isFieldResult(r:TessResult){
  return initial.has(r)||r.source.output==='field'||Object.hasOwn(r.source,'design');
}
