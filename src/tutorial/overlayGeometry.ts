import earcut from 'earcut';
import type {Point} from '../core/types';
import type {Resolution} from './contracts';
import {candidate,bounds,inside,type Candidate} from './targets/cp';
import {displayOutlines,transform,type Affine} from './targets/shapes';

export type ScreenShape=Point[][];
// Each binding contributes one stop. A compound face may have many visible
// outlines, but those outlines are not a sequence of cursor destinations.
export function guideRoute(targets:readonly Resolution[],modelPath:Point[],origin?:Point):Point[]{
  const anchors:Point[]=[];
  for(const target of targets){
    if(target.status!=='resolved')return [];
    const shape=screenShapes([target],false)[0];
    if(!shape?.[0]?.length)return [];
    anchors.push(shapeAnchor(shape));
  }
  if(!anchors.length)return [];
  const first=targets[0];
  const matrix=first.status==='resolved'&&first.geometry.toClient;
  // Old drafts can include model waypoints. Never interpret them as screen coordinates.
  const via=Array.isArray(matrix)&&matrix.length===6?modelPath.map(p=>transform(p,matrix as unknown as Affine)):[];
  const points=anchors.length===1?[...origin?[origin]:[],...via,anchors[0]]:[anchors[0],...via,...anchors.slice(1)];
  return points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]);
}
export function screenShapes(targets:readonly Resolution[],union:boolean):ScreenShape[]{
  const out:ScreenShape[]=[],planes=new Map<string,{matrix:Affine;cells:Candidate[]}>();
  for(const r of targets){
    if(r.status!=='resolved')continue;
    const g=r.geometry;
    if(g.space==='client-regions'){out.push(...g.outlines as ScreenShape[]);continue;}
    if(g.space==='client'){const [x,y,w,h]=g.rect as number[];out.push([[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]]);continue;}
    const matrix=g.toClient as unknown as Affine,key=JSON.stringify(matrix),plane=planes.get(key)??{matrix,cells:[]};
    const parts=g.parts as {kind:Candidate['kind'];material:string;rings:Point[][]}[]|undefined;
    if(parts)for(const p of parts)plane.cells.push(candidate(p.kind,{},p.rings,p.material));
    else plane.cells.push(candidate(r.kind,{},g.rings as Point[][],String(g.materialId??'')));
    planes.set(key,plane);
  }
  for(const plane of planes.values())for(const shape of displayOutlines(plane.cells,union))out.push(shape.map(r=>r.map(p=>transform(p,plane.matrix))));
  return out;
}
export function shapeAnchor(shape:ScreenShape):Point{
  const points=shape.flat(),[x,y,r,b]=bounds(points),mid:Point=[(x+r)/2,(y+b)/2];
  if(shape[0].length<=2||inside(mid,shape))return mid;
  let n=shape[0].length;
  const holes=shape.slice(1).map(r=>{const start=n;n+=r.length;return start;});
  const indices=earcut(points.flat(),holes),triangles: {area:number;center:Point}[]=[];
  for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3).map(j=>points[j]);
    triangles.push({area:Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])),center:[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3]});}
  return triangles.sort((a,b)=>b.area-a.area)[0]?.center??shape[0][0];
}
export interface Box{x:number;y:number;width:number;height:number}
function overlap(a:Box,b:Box){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));}
export function placeText(view:Box,target:Box,size:{width:number;height:number},layout:string,side:string,gap:number,occupied:Box[]){
  const {width:w,height:h}=size,cx=target.x+target.width/2,cy=target.y+target.height/2;
  const slots:Record<string,Point>={right:[target.x+target.width+gap,cy-h/2],left:[target.x-w-gap,cy-h/2],top:[cx-w/2,target.y-h-gap],bottom:[cx-w/2,target.y+target.height+gap],
    subtitle:[view.x+(view.width-w)/2,view.y+view.height-h-4],card:[view.x+5,view.y+5],end:[view.x+view.width-w-5,view.y+5]};
  const order=[layout==='subtitle'||layout==='card'?layout:side,'right','left','top','bottom','subtitle','card','end'];
  const candidates=[...new Set(order)].map(k=>{const [x,y]=slots[k];return {x:Math.max(view.x,Math.min(view.x+view.width-w,x)),y:Math.max(view.y,Math.min(view.y+view.height-h,y)),width:w,height:h};});
  const score=(b:Box)=>occupied.reduce((s,o)=>s+overlap(b,o),0)*4+overlap(b,target);
  return candidates.reduce((best,c)=>score(c)<score(best)?c:best);
}
