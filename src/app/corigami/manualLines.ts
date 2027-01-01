import {BoundsIndex,type Bounds2} from '../../core/boundsIndex';
import type {Point} from '../../core/types';
import type {CoLine,CoMesh} from './protocol';

const validPoint=(p:Point)=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
export function checkManualLines(lines:CoLine[]){
  if(!Array.isArray(lines)||!lines.length)throw Error('手改图缺少纸边和折痕。');
  for(const [i,line] of lines.entries()){
    if(!line||!validPoint(line.a)||!validPoint(line.b))throw Error(`第 ${i+1} 条线的端点超出原纸范围。`);
    const {a,b,angle,border}=line;
    if(a[0]===b[0]&&a[1]===b[1])throw Error(`第 ${i+1} 条线的两个端点重合。`);
    // The mesh validator owns rim classification, including upstream B
    // intersections a few ULPs inside the paper. Keep the coordinates intact.
    if(typeof border!=='boolean'||border&&angle!==0)throw Error(`第 ${i+1} 条线的纸边标记或纸边折角不正确。`);
    if(!Number.isFinite(angle)||Math.abs(angle)>180)throw Error(`第 ${i+1} 条线的折角须在 −180° 至 180° 之间。`);
  }
}

// Allow roundoff at computed intersections only. The topology builder's
// larger join tolerance must not silently shorten or shift a saved crease.
const eps=1e-12;
const bounds=({a,b}:CoLine):Bounds2=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
function span({a,b}:CoLine,p:Point,q:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
  const along=([x,y]:Point)=>((x-a[0])*dx+(y-a[1])*dy)/length;
  const across=([x,y]:Point)=>Math.abs((x-a[0])*dy-(y-a[1])*dx)/length;
  if(across(p)>eps||across(q)>eps)return;
  const t=along(p),u=along(q),start=Math.min(t,u),end=Math.max(t,u);
  if(start>=-eps&&end<=length+eps&&end>start)return [start,end];
}

/** Reuse upstream edge metadata only on a unique original material edge. */
export function parentEdges(lines:CoLine[],pieces:CoLine[]):number[]{
  const index=new BoundsIndex(lines.map(bounds));
  return pieces.map(piece=>{
    const parents=index.query(bounds(piece),eps).filter(k=>span(lines[k],piece.a,piece.b));
    return parents.length===1?parents[0]:-1;
  });
}

/** A line may be split at several new crossings. Every mesh edge must
 * belong to exactly one line and their ordered intervals must tile it. */
export function matchesManualLines(mesh:CoMesh,lines:CoLine[]):boolean{
  try{checkManualLines(lines);}catch{return false;}
  const index=new BoundsIndex(lines.map(bounds)),parts=lines.map(()=>[] as number[][]);
  for(const [e,[i,j]] of mesh.edges.entries()){
    const a=mesh.xy[i],b=mesh.xy[j],angle=mesh.angles[e],border=mesh.assignments[e]==='B';
    let found=false;
    for(const k of index.query(bounds({a,b,angle,border}),eps)){
      const line=lines[k],range=span(line,a,b);
      if(!range)continue;
      if(found||line.angle!==angle||line.border!==border)return false;
      parts[k].push(range);
      found=true;
    }
    if(!found)return false;
  }
  return parts.every((pieces,k)=>{
    if(!pieces.length)return false;
    let end=0;
    for(const [a,b] of pieces.sort((p,q)=>p[0]-q[0])){
      if(Math.abs(end-a)>eps)return false;
      end=b;
    }
    const {a,b}=lines[k];
    return Math.abs(end-Math.hypot(a[0]-b[0],a[1]-b[1]))<=eps;
  });
}
