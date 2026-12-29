import type {Doc,Point} from '../core/types';
import {hasVoxel,type ReliefGrid} from './reliefGrid';
import {reconstruct} from './reliefVerification';
import type {VoxelStep} from './voxelPlan';

type V=[number,number,number];
type Margin={left:number;right:number;top:number;bottom:number};
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const len=(a:V)=>Math.hypot(...a);
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([x,y,z]:V,[a,b,c]:V):V=>[y*c-z*b,z*a-x*c,x*b-y*a];
const normalize=(a:V):V=>{const d=len(a);return [a[0]/d,a[1]/d,a[2]/d];};
const eps=1e-7;
type Line={lo:number;hi:number;m:number;b:number};

// Project all coplanar faces onto a unit tile. Between consecutive vertex,
// tile-boundary and edge-intersection events the ordered edge list is fixed.
// A gap then persists throughout that open strip. Union intervals per strip
// so overlapping paper layers never compensate for missing area elsewhere.
function covers(polys:Point[][],u:number,v:number){
  const breaks=[u,u+1],all:Line[]=[];
  const rows=polys.map(poly=>{
    const lines:Line[]=[];
    poly.forEach(([x,y],i)=>{
      const [p,q]=poly[(i+1)%poly.length];
      if(x>u&&x<u+1)breaks.push(x);
      const lo=Math.max(u,Math.min(x,p)),hi=Math.min(u+1,Math.max(x,p));
      if(hi-lo<1e-12)return;
      const m=(q-y)/(p-x),b=y-m*x;
      const line={lo,hi,m,b};
      lines.push(line);
      for(const bound of [v,v+1]){
        const at=(bound-b)/m;
        if(lo<at&&at<hi)breaks.push(at);
      }
      for(const other of all){
        const at=(other.b-b)/(m-other.m);
        if(lo<at&&at<hi&&other.lo<at&&at<other.hi)breaks.push(at);
      }
      all.push(line);
    });
    return lines;
  });
  breaks.sort((a,b)=>a-b);
  for(let i=1;i<breaks.length;i++){
    if(breaks[i]-breaks[i-1]<eps)continue;
    const t=(breaks[i]+breaks[i-1])/2,ranges:Point[]=[];
    for(const row of rows){
      const ys=row.filter(e=>e.lo<t&&t<e.hi).map(e=>e.m*t+e.b).sort((a,b)=>a-b);
      if(ys.length%2)throw new Error('体素面投影边界无法闭合。');
      for(let j=0;j<ys.length;j+=2)ranges.push([ys[j],ys[j+1]]);
    }
    let end=v;
    for(const [a,b] of ranges.sort((a,b)=>a[0]-b[0])){
      if(a>end+eps)break;
      end=Math.max(end,b);
    }
    if(end<v+1-eps)return false;
  }
  return true;
}

export function verifyVoxels(doc:Doc,grid:ReliefGrid,unit:number,margin:Margin,base?:VoxelStep){
  const {width,height}=grid,{left,right,top,bottom}=margin;
  if(!(Number.isFinite(unit)&&unit>0)||![left,right,top,bottom].every(n=>Number.isFinite(n)&&n>=0))
    throw new Error('体素单位或底板边距无效。');
  const {coords,faces,graph,corner,maxError:gap}=reconstruct(doc);
  const origin=corner(0,0),dx=sub(corner(doc.paper.width,0),origin),dy=sub(corner(0,doc.paper.height),origin);
  const X=normalize(dx),Y=normalize(dy),Z=cross(X,Y);
  const maxError=Math.max(gap,unit*Math.abs(dot(X,Y)),
    Math.abs(len(dx)-(left+width+right)*unit),Math.abs(len(dy)-(top+height+bottom)*unit),
    len(sub(sub(sub(corner(doc.paper.width,doc.paper.height),origin),dx),dy)));
  if(!(maxError<eps*unit))throw new Error('体素底板角点错位或纸面未闭合。');
  const vertices=coords.map((p):V=>{
    const d=sub(p,origin);
    return [dot(d,X)-left*unit,dot(d,Y)-top*unit,dot(d,Z)];
  });
  const xyz=vertices.map(p=>p.map(c=>c/unit));
  const key=(k:number,a:number,u:number,v:number)=>[k,a,u,v].join(',');
  const tiles=new Map<string,Point[][]>();
  const heightMap=grid.cells.map(row=>row.map(()=>-Infinity));
  const roofs=new Map<string,{x:number;y:number;z:number}>();
  // Use cyclic projections X -> YZ, Y -> ZX, Z -> XY. Only integer
  // planes support a voxel face. Diagonal corner tucks remain in the mesh.
  for(const face of faces)for(let k=0;k<3;k++){
    const a=Math.round(xyz[face[0]][k]);
    if(!face.every(i=>Math.abs(xyz[i][k]-a)<eps))continue;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    const poly=face.map((i):Point=>{
      const x=xyz[i][(k+1)%3],y=xyz[i][(k+2)%3];
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      return [x,y];
    });
    for(let x=Math.max(0,Math.floor(x0+eps));x<x1-eps;x++)
      for(let y=Math.max(0,Math.floor(y0+eps));y<y1-eps;y++){
        const id=key(k,a,x,y);
        if(!tiles.has(id))tiles.set(id,[]);
        tiles.get(id)!.push(poly);
        if(k===2&&x<width&&y<height)roofs.set(id,{x,y,z:a});
      }
    break;
  }
  const coverage=new Map<string,boolean>();
  function complete(id:string,x:number,y:number){
    if(!coverage.has(id))coverage.set(id,covers(tiles.get(id)??[],x,y));
    return coverage.get(id)!;
  }
  for(const [id,{x,y,z}] of roofs)if(z>heightMap[y][x]&&complete(id,x,y))heightMap[y][x]=z||0;
  let checkedFaces=0;
  function requireFace(k:number,a:number,x:number,y:number){
    if(!complete(key(k,a,x,y),x,y))
      throw new Error('体素外表面覆盖不完整，'+'XYZ'[k]+'='+a+'，面内坐标 ('+x+', '+y+')。');
    checkedFaces++;
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!hasVoxel(grid,x,y,0))requireFace(2,0,x,y);
    let highest=0;
    for(let z=0;z<grid.cells[y][x];z++){
      if(!hasVoxel(grid,x,y,z))continue;
      highest=z+1;
      for(const side of [-1,1]){
        const offset=side>0?1:0;
        if(!hasVoxel(grid,x+side,y,z))requireFace(0,x+offset,y,z);
        if(!hasVoxel(grid,x,y+side,z))requireFace(1,y+offset,z,x);
        if((z>0||side>0)&&!hasVoxel(grid,x,y,z+side))requireFace(2,z+offset,x,y);
      }
    }
    if(heightMap[y][x]!==highest)throw new Error('体素列 ('+x+', '+y+') 的实测高度与目标不符。');
  }
  // The paper supporting a detached cluster must itself be present, down
  // to the base. At an attachment a tile may instead be part of the solid.
  const alongY=base?.supportAxis==='y';
  let checkedSupport=0;
  for(const {i,z} of base?.supports??[]){
    const at=i-(alongY?top:left);
    for(let j=0;j<(alongY?width:height);j++)for(let k=0;k<=z;k++){
      const occupied=(t:number)=>alongY?hasVoxel(grid,j,t,k):hasVoxel(grid,t,j,k);
      if(occupied(at)||occupied(at-1))continue;
      requireFace(alongY?1:0,at,alongY?k:j,alongY?j:k);
      checkedSupport++;
    }
  }
  return {vertices,faces,unit,heightMap,maxError,graph,checkedFaces,checkedSupport};
}
