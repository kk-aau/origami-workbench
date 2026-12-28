import type {Point} from '../core/types';
import type {PlacementSource} from './cpPlacement';

export interface StageNode {id:string;point:Point}

export function stageBoundaryNodes({doc,bounds}:PlacementSource,includeAuxiliary:boolean):StageNode[]{
  const {minX,minY,maxX,maxY}=bounds;
  const nodes:StageNode[]=[
    {id:'nw',point:[minX,minY]},{id:'ne',point:[maxX,minY]},
    {id:'se',point:[maxX,maxY]},{id:'sw',point:[minX,maxY]},
  ];

  // Intersect each side independently. Sorting avoids pairwise scans and
  // makes the result independent of the order of the source segments.
  function side(axis:0|1,fixed:number,lo:number,hi:number){
    if(lo===hi)return;
    const other=axis===0?1:0;
    const values:number[]=[];
    const endpoints=new Set<number>();
    function add(value:number){
      if(value>lo&&value<hi)values.push(value);
    }
    for(const {a,b,assignment} of doc.segments){
      if(assignment==='A'&&!includeAuxiliary)continue;
      if(a[axis]===fixed)endpoints.add(a[other]);
      if(b[axis]===fixed)endpoints.add(b[other]);
      const [p,q]=a[axis]<b[axis]?[a,b]:[b,a];
      if(p[axis]<fixed&&fixed<q[axis]){
        const left=fixed-p[axis],right=q[axis]-fixed;
        const span=q[axis]-p[axis];
        add(left<=right?p[other]+(q[other]-p[other])*(left/span)
          :q[other]+(p[other]-q[other])*(right/span));
      }
    }
    if(includeAuxiliary)for(const obj of doc.objects??[]){
      if(obj.kind!=='circle')continue;
      const {center,radius}=obj;
      const d=Math.abs(center[axis]-fixed);
      // A circle can itself define the bounds. Subtracting its center
      // again may turn a tangent into two spurious intersections.
      if(fixed===center[axis]+radius||fixed===center[axis]-radius)add(center[other]);
      else if(d<radius){
        const offset=Math.sqrt((radius-d)*(radius+d));
        add(center[other]-offset);
        add(center[other]+offset);
      }
    }
    for(const value of endpoints)add(value);
    const tolerance=4*Number.EPSILON*Math.max(Math.abs(lo),Math.abs(hi),hi-lo);
    let previous=lo;
    for(const value of values.sort((a,b)=>a-b)){
      if(value===previous)continue;
      if(!endpoints.has(value)&&(value-previous<=tolerance||hi-value<=tolerance))continue;
      if(endpoints.has(value)&&previous!==lo&&!endpoints.has(previous)&&value-previous<=tolerance)nodes.pop();
      const point:Point=axis===0?[fixed,value]:[value,fixed];
      nodes.push({id:`edge-${point[0]},${point[1]}`,point});
      previous=value;
    }
  }
  side(1,minY,minX,maxX);
  side(0,maxX,minY,maxY);
  if(maxY!==minY)side(1,maxY,minX,maxX);
  if(maxX!==minX)side(0,minX,minY,maxY);
  return nodes;
}

