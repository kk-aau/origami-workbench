import type {Point} from '../core/types';
import {pointBounds} from '../core/pointBounds';
import {materialOrientation,materialPointInside} from '../core/materialTraceGeometry';

/** Test the whole pointer segment, including a shared border and vertex. */
export function diagramCPFaceSweep(vertices:readonly Point[],faces:readonly {rings:readonly (readonly number[])[]}[]){
  const regions=faces.map(face=>{
    const rings=face.rings.map(ring=>ring.map(v=>vertices[v]));
    return {rings,bounds:pointBounds(rings[0])};
  });
  return (a:Point,b:Point,visited:Set<number>)=>{
    const box=pointBounds([a,b]);
    const disjoint=(x:number,y:number,min:number,max:number)=>Math.max(x,y)<min||Math.min(x,y)>max;
    regions.forEach(({rings,bounds},index)=>{
      if(visited.has(index)||bounds.maxX<box.minX||bounds.minX>box.maxX||bounds.maxY<box.minY||bounds.minY>box.maxY)return;
      const touches=rings.some(ring=>ring.some((c,i)=>{
        const d=ring[(i+1)%ring.length];
        if(disjoint(c[0],d[0],box.minX,box.maxX)||disjoint(c[1],d[1],box.minY,box.maxY))return false;
        return materialOrientation(a,b,c)*materialOrientation(a,b,d)<=0&&materialOrientation(c,d,a)*materialOrientation(c,d,b)<=0;
      }));
      if(touches||materialPointInside(a,rings[0])&&!rings.slice(1).some(hole=>materialPointInside(a,hole)))visited.add(index);
    });
  };
}

/** Sizes are in the same 256-unit viewBox as the paper, never screen pixels. */
export function diagramCPHitAreas(vertices:readonly Point[],edges:readonly (readonly [number,number])[],faces:readonly {rings:readonly (readonly number[])[];clearance:number}[]){
  const vertexRadii=vertices.map(()=>4.5),edgeWidths=edges.map(()=>5);
  const edgeIndices=new Map<string,number[]>();
  const key=(a:number,b:number)=>a<b?`${a},${b}`:`${b},${a}`;
  edges.forEach(([a,b],index)=>{
    if(!vertices[a]||!vertices[b])return;
    const length=Math.hypot(vertices[a][0]-vertices[b][0],vertices[a][1]-vertices[b][1]);
    if(length>1e-6){
      vertexRadii[a]=Math.min(vertexRadii[a],length*.22);
      vertexRadii[b]=Math.min(vertexRadii[b],length*.22);
      edgeWidths[index]=Math.min(edgeWidths[index],length*.24);
    }
    const pair=key(a,b),indices=edgeIndices.get(pair)??[];indices.push(index);edgeIndices.set(pair,indices);
  });
  for(const {rings,clearance} of faces){
    if(!Number.isFinite(clearance)||clearance<=0)continue;
    for(const ring of rings)ring.forEach((v,i)=>{
      // Leave a clear interior around every face's label point, including slivers.
      vertexRadii[v]=Math.min(vertexRadii[v],clearance*.4);
      for(const edge of edgeIndices.get(key(v,ring[(i+1)%ring.length]))??[])
        edgeWidths[edge]=Math.min(edgeWidths[edge],clearance*.8);
    });
  }
  return {vertexRadii,edgeWidths};
}
