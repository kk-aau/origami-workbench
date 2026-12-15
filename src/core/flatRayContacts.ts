import {distance,polygonArea} from './geometry';
import {flatCreaseIncidence} from './flatCreaseSupport';
import {acceptsRigidBoundaryGaps} from './flatRigidBoundaryGaps';
import {materialLengthError} from './flatRoundoffRecovery';
import type {FoldGraph,FlatFoldResult,Point} from './types';

/** A generated hinge passes through a specified vertex or centroid. Only
 * the constructor and its worker message carry these transient constraints.
 * Neither FOLD attributes nor saved model fields supply evidence. */
export type FlatRay={edge:number;origin:number;through:number[]};
export type FlatRayConstruction={binding:string;rays:FlatRay[]};
const constructions=new WeakMap<FoldGraph,FlatRayConstruction>();
export function bindFlatRays(source:FoldGraph,rays:FlatRay[]):FlatRayConstruction {
 const evidence={binding:JSON.stringify([source,rays]),rays};
 constructions.set(source,evidence);
 return evidence;
}

/** Choose the material-side rounding of independently known contacts
 * before any layer solve. Never derive a correction from a layer outcome. */
export function applyFlatRays(input:FlatFoldResult,source:FoldGraph,eps:number,
 evidence:FlatRayConstruction|null|undefined=constructions.get(source)):FlatFoldResult{
 if(!evidence||input.geometry.status!=='ready'||input.geometry.modified||
    !Number.isFinite(eps)||eps<=0)return input;
 const {vertices:raw,graph,startingFace=0}=input.geometry,faces=source.faces_vertices,cp=source.vertices_coords;
 const {rays}=evidence;
 if(!graph||!faces?.[startingFace]||source.faces_holes||source.zhezhi_flatCreases||
    !Array.isArray(rays)||!rays.length||rays.length>source.edges_vertices.length||
    raw.length!==cp.length||raw.some(p=>!p.every(Number.isFinite))||
    source.edges_assignment.some((a,i)=>a!=='B'&&
     (a!=='M'&&a!=='V'||source.edges_foldAngle[i]!== (a==='M'?-180:180))))return input;
 const vertex=(i:number)=>Number.isInteger(i)&&i>=0&&i<cp.length;
 const ends=new Set<number>(),fixed=new Set<number>();
 for(const ray of rays){
  if(!ray||!Number.isInteger(ray.edge)||!vertex(ray.origin)||!Array.isArray(ray.through)||
     ![1,3].includes(ray.through.length)||!ray.through.every(vertex))return input;
  const pair=source.edges_vertices[ray.edge];
  if(!pair?.includes(ray.origin)||source.edges_assignment[ray.edge]==='B')return input;
  ends.add(pair[0]===ray.origin?pair[1]:pair[0]);
  fixed.add(ray.origin);
  for(const i of ray.through)fixed.add(i);
 }
 if(ends.size!==rays.length||Array.from(ends).some(i=>fixed.has(i))||
    JSON.stringify([source,rays])!==evidence.binding)return input;
 const owners=flatCreaseIncidence(source).edges_faces!;
 const vertices=raw.slice();
 const noise=4*Number.EPSILON*raw.reduce((s,[x,y])=>Math.max(s,Math.abs(x),Math.abs(y)),1);
 const before=materialLengthError(cp,raw,faces);
 if(!Number.isFinite(before)||before>eps||before<=noise)return input;
 let moved=0;
 for(const {edge,origin,through} of rays){
  const [a,b]=source.edges_vertices[edge],end=a===origin?b:a;
  const q=raw[origin],p=through.reduce(([x,y],i):Point=>[x+raw[i][0]/through.length,y+raw[i][1]/through.length],[0,0] as Point);
  const x=p[0]-q[0],y=p[1]-q[1],len=distance(q,p),factor=distance(raw[end],q)/len;
  if(!(len>eps&&factor>1&&Number.isFinite(factor))||owners[edge]?.length!==2)return input;
  const sides=new Set(owners[edge].flatMap(f=>faces[f]).filter(i=>i!==origin&&i!==end).map(i=>
   Math.sign(x*(raw[i][1]-q[1])-y*(raw[i][0]-q[0]))));
  if(sides.size!==1||sides.has(0))return input;
  // A few floating-point units suffice to avoid rounding the target into
  // the opposite half-plane and fabricating a crossing in exact coverage.
  const side=sides.has(1)?1:-1;
  vertices[end]=[q[0]+x*factor-side*y*noise/len,q[1]+y*factor+side*x*noise/len];
  moved=Math.max(moved,distance(vertices[end],raw[end]));
 }
 if(!(moved>noise&&moved<=Math.min(eps,before+noise))||
    !(materialLengthError(cp,vertices,faces)<=before+noise)||
    faces[startingFace].some(i=>distance(vertices[i],cp[i])>eps)||
    faces.some(face=>polygonArea(face.map(i=>raw[i]))*polygonArea(face.map(i=>vertices[i]))<=0)||
    !acceptsRigidBoundaryGaps(source,vertices,eps))return input;
 return {...input,geometry:{...input.geometry,vertices,graph:{...graph,vertices_coords:vertices}},
   warnings:[...input.warnings,'已依据原构造的折线接触方向校准折后形，最大调整 '+moved.toExponential(2)+' 毫米。']};
}
