import earcut from 'earcut';
import type {Point} from '../core/types';
import {trianglesOverlap} from '../engine/simSurfaceLayers';

type Vec = readonly [number, number, number];
type Ring = readonly Vec[];
type SeamFace = {face:number; rings:readonly Ring[]} | {face:number; points:Ring; holes?:readonly Ring[]};
interface EdgeSide {face:number; edge:number; a:Vec; b:Vec}
interface BoundFace {
  face:number;
  rings:readonly Ring[];
  normal:Vec;
  lower:number[];
  upper:number[];
  axis:number;
  triangles:Map<number,Point[][]>;
}
export interface SeamLayers {
  groups:number[][];
  layerOf:Map<number,number>;
  directOverlaps:Map<number,Set<number>>;
  tolerance:number;
  faces:Map<number,BoundFace>;
}
const difference = (a:Vec, b:Vec):Vec => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const dot = (a:Vec, b:Vec) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a:Vec, b:Vec):Vec => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const distance = (a:Vec, b:Vec) => Math.hypot(...difference(a,b));

function prepare(face:SeamFace):BoundFace {
  const rings='rings' in face ? face.rings : [face.points,...face.holes??[]];
  const outer=rings[0]??[], lower=[Infinity,Infinity,Infinity], upper=[-Infinity,-Infinity,-Infinity];
  for(const ring of rings) for(const point of ring) for(let axis=0;axis<3;axis++) {
    lower[axis]=Math.min(lower[axis],point[axis]);
    upper[axis]=Math.max(upper[axis],point[axis]);
  }
  const sum:[number,number,number]=[0,0,0];
  for(let i=1;i+1<outer.length;i++){
    const n=cross(difference(outer[i],outer[0]),difference(outer[i+1],outer[0]));
    for(let k=0;k<3;k++) sum[k]+=n[k];
  }
  const length=Math.hypot(...sum);
  const normal:Vec=length ? [sum[0]/length,sum[1]/length,sum[2]/length] : [0,0,0];
  const axis=normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  return {face:face.face,rings,normal,lower,upper,axis,triangles:new Map()};
}

/** Every face in a comparison uses the same world projection, including vertical sheets. */
function projectedTriangles(face:BoundFace,axis:number) {
  const cached=face.triangles.get(axis);
  if(cached) return cached;
  const points:Point[]=[], holes:number[]=[];
  face.rings.forEach((ring,i)=>{
    if(i) holes.push(points.length);
    for(const p of ring) points.push([p[(axis+1)%3],p[(axis+2)%3]]);
  });
  const indices=earcut(points.flat(),holes,2), triangles:Point[][]=[];
  for(let i=0;i<indices.length;i+=3) triangles.push([points[indices[i]],points[indices[i+1]],points[indices[i+2]]]);
  face.triangles.set(axis,triangles);
  return triangles;
}

function strictlyOverlaps(a:BoundFace,b:BoundFace,tolerance:number) {
  if(a.lower.some((v,i)=>v>b.upper[i]+tolerance || b.lower[i]>a.upper[i]+tolerance)) return false;
  if(Math.abs(dot(a.normal,b.normal))<1-1e-10) return false;
  const inPlane=(sheet:BoundFace,other:BoundFace)=>other.rings.every(ring=>ring.every(point=>
    Math.abs(dot(sheet.normal,difference(point,sheet.rings[0][0])))<=tolerance));
  if(!inPlane(a,b) || !inPlane(b,a)) return false;
  const first=projectedTriangles(a,a.axis), second=projectedTriangles(b,a.axis);
  return first.some(p=>second.some(q=>trianglesOverlap(p,q,tolerance)));
}

/** Groups affect selection in this pose only; source faces, cuts and hinges retain their identity. */
export function buildSeamLayers(input:readonly SeamFace[]):SeamLayers {
  const faces=input.map(prepare), lower=[Infinity,Infinity,Infinity], upper=[-Infinity,-Infinity,-Infinity];
  for(const f of faces) for(let i=0;i<3;i++){
    lower[i]=Math.min(lower[i],f.lower[i]); upper[i]=Math.max(upper[i],f.upper[i]);
  }
  const tolerance=2048*Number.EPSILON*Math.max(1,...upper.map((max,i)=>max-lower[i]));
  const directOverlaps=new Map(faces.map(f=>[f.face,new Set<number>()]));
  const sweep=[...faces].sort((a,b)=>a.lower[0]-b.lower[0]);
  for(let i=0;i<sweep.length;i++) for(let j=i+1;j<sweep.length;j++){
    const a=sweep[i],b=sweep[j];
    if(b.lower[0]>a.upper[0]+tolerance) break;
    if(strictlyOverlaps(a,b,tolerance)){
      directOverlaps.get(a.face)!.add(b.face);
      directOverlaps.get(b.face)!.add(a.face);
    }
  }
  const groups:number[][]=[], layerOf=new Map<number,number>();
  for(const f of faces){
    if(layerOf.has(f.face)) continue;
    const members=[f.face], layer=groups.length;
    layerOf.set(f.face,layer);
    for(const id of members) for(const next of directOverlaps.get(id)!){
      if(!layerOf.has(next)){members.push(next);layerOf.set(next,layer);}
    }
    groups.push(members.sort((a,b)=>a-b));
  }
  return {groups,layerOf,directOverlaps,tolerance,faces:new Map(faces.map(f=>[f.face,f]))};
}

function shareSegment(a:EdgeSide,b:EdgeSide,tolerance:number,whole:boolean) {
  if(whole) return distance(a.a,b.a)<=tolerance && distance(a.b,b.b)<=tolerance ||
    distance(a.a,b.b)<=tolerance && distance(a.b,b.a)<=tolerance;
  const direction=difference(a.b,a.a), length=Math.hypot(...direction);
  if(length<=tolerance) return false;
  const start=difference(b.a,a.a), end=difference(b.b,a.a);
  if(Math.hypot(...cross(direction,start))>tolerance*length ||
    Math.hypot(...cross(direction,end))>tolerance*length) return false;
  const u=dot(start,direction)/length, v=dot(end,direction)/length;
  return Math.min(length,Math.max(u,v))-Math.max(0,Math.min(u,v))>tolerance;
}

function inward(face:BoundFace,bank:EdgeSide,tolerance:number):Vec|undefined {
  // Holes have opposite winding to the exterior. The same cross product
  // points toward material for both kinds of ring.
  for(const ring of face.rings) for(let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    if(shareSegment(bank,{...bank,a,b},tolerance,false)) return cross(face.normal,difference(b,a));
  }
}

export function coincidentSeamEdges<T extends EdgeSide>(
  layers:SeamLayers, selected:T, candidates:readonly T[], mode:'segment'|'hinge'='segment',
):T[] {
  const group=layers.layerOf.get(selected.face);
  if(group===undefined||layers.groups[group].length===1)return [selected];
  const byFace=new Map<number,T[]>();
  for(const side of candidates){
    // Keep the opposite bank of the originally picked cut independently selectable.
    if(side.edge===selected.edge||layers.layerOf.get(side.face)!==group)continue;
    const sides=byFace.get(side.face);
    if(sides)sides.push(side);
    else byFace.set(side.face,[side]);
  }
  const matches=[selected];
  const matched=new Set<T>();
  for(const current of matches){
    const direction=inward(layers.faces.get(current.face)!,current,layers.tolerance);
    if(!direction)continue;
    for(const face of layers.directOverlaps.get(current.face)!){
      for(const side of byFace.get(face)??[]){
        if(matched.has(side)||side.edge===current.edge)continue;
        if(!shareSegment(current,side,layers.tolerance,mode==='segment'))continue;
        const other=inward(layers.faces.get(face)!,side,layers.tolerance);
        if(other&&dot(direction,other)>0){matched.add(side);matches.push(side);}
      }
    }
    // Joining compares both endpoints of the selected boundary. A rotation
    // also reaches shorter collinear hinges through intermediate material.
    if(mode==='segment')break;
  }
  return matches;
}

/** Map a delta from one material hinge to the co-moving hinge's CP mountain/valley convention. */
export function seamHingeDirection(a:EdgeSide & {materialSide:1|-1}, b:EdgeSide & {materialSide:1|-1}):1|-1 {
  const sameAxis=dot(difference(a.b,a.a),difference(b.b,b.a))>=0;
  return (sameAxis === (a.materialSide===b.materialSide)) ? 1 : -1;
}
