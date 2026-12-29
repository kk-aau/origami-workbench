import ear from 'rabbit-ear';
import {splitIntersections} from '../core/geometry';
import type {Doc, Point} from '../core/types';
import type {ReliefGrid, ReliefTop} from './reliefGrid';

type V = [number,number,number];
type Frame = {o:V;u:V;v:V};
const sub=([x,y,z]:V,b:V):V=>[x-b[0],y-b[1],z-b[2]];
const add=([x,y,z]:V,b:V):V=>[x+b[0],y+b[1],z+b[2]];
const mul=([x,y,z]:V,k:number):V=>[x*k,y*k,z*k];
const len=(a:V)=>Math.hypot(...a);
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([a,b,c]:V,[x,y,z]:V):V=>[b*z-c*y,c*x-a*z,a*y-b*x];
const normalize=(a:V)=>mul(a,1/len(a));
const lift=({o,u,v}:Frame,[x,y]:Point)=>add(o,add(mul(u,x),mul(v,y)));

// Transport each rigid face through the CP hinges. A second path must
// reproduce both tangent vectors, even for a loop around a single vertex.
export function reconstruct({name,paper,segments}:Doc){
  // Preserve the shared CP intersection pass (cube pleats can cross),
  // but only ask Rabbit Ear for planar faces, not unused adjacency tables.
  const {segments:split,warnings}=splitIntersections({schemaVersion:2,name,paper,segments});
  if(warnings.length)throw new Error(warnings[0]);
  const cp:Point[]=[],ids=new Map<string,number>();
  function index(p:Point){
    const key=p.join(','),id=ids.get(key);
    if(id!==undefined)return id;
    ids.set(key,cp.length);
    return cp.push(p)-1;
  }
  const edges=split.map(({a,b}):[number,number]=>[index(a),index(b)]);
  const angles=split.map(({angle,assignment})=>{
    if(angle==null||!Number.isFinite(angle)||Math.abs(angle)>180||
       !(assignment==='M'?angle<0:assignment==='V'?angle>0:(assignment==='B'||assignment==='F')&&angle===0))
      throw new Error('方格折痕缺少有效的目标角度。');
    return angle;
  });
  const {faces_vertices:faces,faces_edges:bounds}:{faces_vertices:number[][];faces_edges:number[][]}=
    ear.graph.makePlanarFaces({vertices_coords:cp,edges_vertices:edges});
  const incidence=new Uint32Array(edges.length);
  for(const row of bounds)for(const e of row)incidence[e]++;
  if(!faces.length||faces.length!==edges.length-cp.length+1||
    split.some((s,i)=>incidence[i]!== (s.assignment==='B'?1:2)))throw new Error('无法建立完整的方格纸面。');
  const n=cp.length,adjacent=new Map<number,number>();

  faces.forEach((face,i)=>face.forEach((a,k)=>{
    const key=a*n+face[(k+1)%face.length];
    if(adjacent.has(key))throw new Error('纸面边邻接冲突。');
    adjacent.set(key,i);
  }));
  const frames:Frame[]=[{o:[0,0,0],u:[1,0,0],v:[0,1,0]}],queue=[0],coords:V[]=[];
  let maxError=0;
  for(const i of queue){
    const frame=frames[i],face=faces[i];
    face.forEach((a,k)=>{
      const b=face[(k+1)%face.length],p=lift(frame,cp[a]),j=adjacent.get(b*n+a);
      coords[a]??=p;
      maxError=Math.max(maxError,len(sub(coords[a],p)));
      if(j===undefined)return;
      const angle=angles[bounds[i][k]];

      const axis=normalize(sub(lift(frame,cp[b]),p)),r=-angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
      const rotate=(w:V)=>add(add(mul(w,c),mul(axis,(1-c)*dot(w,axis))),mul(cross(axis,w),s));
      const u=rotate(frame.u),v=rotate(frame.v);
      if(frames[j]){
        const du=len(sub(frames[j].u,u)),dv=len(sub(frames[j].v,v));
        if(!(Math.max(du,dv)<1e-7))throw new Error('相邻面折角无法闭合。');
      }else{
        frames[j]={o:add(p,rotate(sub(frame.o,p))),u,v};
        queue.push(j);
      }
    });
  }
  if(queue.length!==faces.length)throw new Error('方格纸面不连通。');
  for(const [a,b] of edges){
    if(!coords[a]||!coords[b])throw new Error('折痕没有形成完整的面。');
    const d=Math.hypot(cp[a][0]-cp[b][0],cp[a][1]-cp[b][1]);
    maxError=Math.max(maxError,Math.abs(d-len(sub(coords[a],coords[b]))));
  }
  const corner=(x:number,y:number)=>{
    const i=cp.findIndex(([a,b])=>Math.hypot(a-x,b-y)<1e-7);
    if(!coords[i])throw new Error('方格纸面缺少边角。');
    return coords[i];
  };
  const graph={vertices_coords:cp,edges_vertices:edges,edges_assignment:split.map(s=>s.assignment),
    edges_foldAngle:angles,faces_vertices:faces,faces_edges:bounds};
  return {cp,faces,coords,frames,maxError,corner,graph};
}

// Intersect a CP face with the specified unit square. Summing signed
// areas also handles a concave face crossing the square more than once.
function areaInSquare(poly:Point[],x:number,y:number){
  let points=poly;
  for(const axis of [0,1])for(const sign of [1,-1]){
    const bound=(axis===0?x:y)+(sign<0?1:0),out:Point[]=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      const u=sign*(a[axis]-bound),v=sign*(b[axis]-bound);
      if(u>=0)out.push(a);
      if((u<0)!==(v<0)){
        const t=u/(u-v);
        out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
    }
    points=out;
  }
  let area=0;
  points.forEach(([a,b],i)=>{
    const [c,d]=points[(i+1)%points.length];
    area+=(a-x)*(d-y)-(b-y)*(c-x);
  });
  return Math.abs(area)/2;
}

// The CP alone supplies the 3D pose. The two constructions differ by
// their perimeter: cube has a one-cell border, terrain a half-unit skirt.
// Neither a target vertex array nor a target height participates in folding.
export function verifyRelief(doc:Doc,grid:ReliefGrid,tops:ReliefTop[]){
  const {width,height,cells}=grid;
  const {cp,faces,coords,frames,corner,graph,maxError:gap}=reconstruct(doc);
  const origin=corner(0,0),dx=sub(corner(doc.paper.width,0),origin),dy=sub(corner(0,doc.paper.height),origin);
  const first=tops[0]?.points;
  const unit=first?first[1][0]-first[0][0]:doc.paper.width/(width+2);
  if(!(unit>0&&Number.isFinite(unit)))throw new Error('方格尺寸无效。');
  const border=Math.abs(len(dx)/unit-width-2)<1e-7?1:0;
  const X=normalize(dx),Y=normalize(dy),Z=cross(X,Y);
  let maxError=Math.max(gap,Math.abs(len(dx)-(width+2*border)*unit),
    Math.abs(len(dy)-(height+2*border)*unit),Math.abs(dot(X,Y))*unit);
  const align=(p:V):V=>{
    const d=sub(p,origin);
    return [dot(d,X)-border*unit,dot(d,Y)-border*unit,dot(d,Z)-(border?0:unit/2)];
  };
  const vertices=coords.map(align);
  const heightMap=cells.map(row=>row.map(()=>0));
  const tiles=new Map<string,{top:ReliefTop;area:number}>(),seen=new Set<number>();
  // All roof origins are integral in CP grid units, except for the
  // terrain's half-unit horizontal offset. Index by origin for local clipping.
  const offset=border?0:.5;
  for(const top of tops){
    const {x,y,points}=top;
    const i=Math.round(points[0][0]/unit-offset),j=Math.round(points[0][1]/unit);
    const key=i+','+j;
    if(points.length!==4||cells[y]?.[x]===undefined||tiles.has(key)||seen.has(y*width+x))
      throw new Error('顶面索引无效或重复。');
    points.forEach(([a,b],k)=>{
      maxError=Math.max(maxError,Math.abs(a-(i+offset+(k===1||k===2?1:0))*unit),Math.abs(b-(j+(k>=2?1:0))*unit));
    });
    seen.add(y*width+x);
    tiles.set(key,{top,area:0});
  }
  faces.forEach((face,f)=>{
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    const poly=face.map((a):Point=>{
      const x=cp[a][0]/unit-offset,y=cp[a][1]/unit;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      return [x,y];
    });
    for(let i=Math.floor(left);i<right;i++)for(let j=Math.floor(top);j<bottom;j++){
      const tile=tiles.get(i+','+j);
      if(!tile)continue;
      const area=areaInSquare(poly,i,j);
      if(area<1e-12)continue;
      const {x,y,points}=tile.top;
      const corners=points.map(p=>align(lift(frames[f],p)));
      if(!tile.area)heightMap[y][x]=corners[0][2]/unit;
      tile.area+=area;
      corners.forEach((p,k)=>{
        const expected:V=[(x+(k===1||k===2?1:0))*unit,(y+(k>=2?1:0))*unit,heightMap[y][x]*unit];
        maxError=Math.max(maxError,len(sub(p,expected)));
      });
    }
  });
  for(const {area} of tiles.values())if(!(Math.abs(area-1)<1e-7))throw new Error('顶面没有完整覆盖。');
  // A missing cube reference must not turn a real raised tile into a zero.
  // Check the upper horizontal envelope independently of the CP roof labels.
  const highest=cells.map(row=>row.map(()=>-Infinity));
  for(const face of faces){
    const z=vertices[face[0]][2]/unit;
    if(!face.every(a=>Math.abs(vertices[a][2]/unit-z)<1e-7))continue;
    let left=width,right=0,top=height,bottom=0;
    const poly=face.map((a):Point=>{
      const x=vertices[a][0]/unit,y=vertices[a][1]/unit;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      return [x,y];
    });
    for(let x=Math.max(0,Math.floor(left));x<Math.min(width,right);x++)
      for(let y=Math.max(0,Math.floor(top));y<Math.min(height,bottom);y++)
        if(areaInSquare(poly,x,y)>1e-8)highest[y][x]=Math.max(highest[y][x],z);
  }
  cells.forEach((row,y)=>row.forEach((h,x)=>{
    if((!border||h!==0)&&!seen.has(y*width+x))throw new Error('缺少方格顶面。');
    if(!(Math.abs(heightMap[y][x]-h)<1e-7&&Math.abs(highest[y][x]-h)<1e-7))throw new Error('实际折叠高度与目标不符。');
    heightMap[y][x]=Math.round(heightMap[y][x])||0;
  }));
  if(!(maxError<unit*1e-7))throw new Error('折叠纸面未闭合或顶面错位。');
  return {vertices,faces,heightMap,maxError,unit,graph};
}
