import {polygonArea} from '../core/polygonArea';

/** Logical grid coordinates, origin at the top left. Each polygon is an outer
 * ring followed by any holes. Closing a ring is implicit. Polygon ink and
 * half-grid ink are combined by union, including after legacy brush edits. */
export type GridVertex=[number,number];
export type GridRegions=GridVertex[][][];
export interface GridShape {rows:string[];regions?:GridRegions}

export function copyShape({rows,regions}:GridShape):GridShape{
  return regions?.length?{rows:rows.slice(),regions:regions.map(p=>p.map(r=>r.map(([x,y])=>[x,y])))}:{rows:rows.slice()};
}

export function sameShape(a:GridShape|null|undefined,b:GridShape|null|undefined){
  return a===b||(!a&&!b)||!!a&&!!b&&a.rows.length===b.rows.length&&
    a.rows.every((row,i)=>row===b.rows[i])&&
    (a.regions===b.regions||JSON.stringify(a.regions??[])===JSON.stringify(b.regions??[]));
}

export function sameVertex(a:GridVertex,b:GridVertex){return a[0]===b[0]&&a[1]===b[1];}

function turn(a:GridVertex,b:GridVertex,c:GridVertex){
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
}
function between(a:GridVertex,b:GridVertex,c:GridVertex){
  return (a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>=0;
}
function meets(a:GridVertex,b:GridVertex,c:GridVertex,d:GridVertex){
  for(const k of [0,1]){
    if(Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.min(a[k],b[k])>Math.max(c[k],d[k]))return false;
  }
  return turn(a,b,c)*turn(a,b,d)<=0&&turn(c,d,a)*turn(c,d,b)<=0;
}

/** Only the new segment is tested during drawing. Consecutive straight
 * segments are fine, but a reversal would retrace an already drawn edge. */
export function segmentError(points:GridVertex[],point:GridVertex){
  const n=points.length;
  if(!n)return '';
  const a=points[n-1],closing=sameVertex(points[0],point);
  if(sameVertex(a,point))return '请点另一个网格交点。';
  if(closing&&n<3)return '至少选三个不同的交点，再点起点闭合。';
  if(closing&&polygonArea(points)===0)return '这些点没有围出面积，请再选一个交点。';
  if(n>1&&!turn(points[n-2],a,point)&&between(points[n-2],a,point)||
    closing&&!turn(a,point,points[1])&&between(a,point,points[1]))return '这条边会重叠，请换一个交点。';
  for(let i=closing?1:0;i<n-2;i++){
    if(meets(points[i],points[i+1],a,point))return '这条边会碰到之前的边，请换一个交点。';
  }
  return '';
}

export function snapVertex(x:number,y:number,size:number):GridVertex{
  const snap=(v:number)=>Math.max(0,Math.min(size,Math.round(v)));
  return [snap(x),snap(y)];
}

/** Brush vertices are integers. Intersections created by erasing and
 * half-cell translations need fractional coordinates when restored. */
export function readRegions(raw:unknown,size:number):GridRegions{
  const invalid=()=>{throw Error('字形的多边形轮廓无效或超出网格。');};
  if(!Array.isArray(raw)||!raw.length)return invalid();
  return Array.from(raw,polygon=>{
    if(!Array.isArray(polygon)||!polygon.length)return invalid();
    return Array.from(polygon,ring=>{
      if(!Array.isArray(ring)||ring.length<3)return invalid();
      const result:GridVertex[]=[];
      for(const point of ring){
        if(!Array.isArray(point)||point.length!==2||!point.every(d=>Number.isFinite(d)&&d>=0&&d<=size))return invalid();
        const p:GridVertex=[point[0],point[1]];
        if(result.length&&sameVertex(result[0],p)||segmentError(result,p))return invalid();
        result.push(p);
      }
      if(segmentError(result,result[0]))return invalid();
      return result;
    });
  });
}

/** All grid masks have positive winding. Keep outer contours positive and
 * holes negative so SVG's nonzero rule preserves overlapping strokes. */
export function regionPath(regions:GridRegions|undefined){
  return (regions??[]).map(p=>p.map((r,i)=>{
    const pts=(polygonArea(r)>0)===(i===0)?r:r.slice().reverse();
    return 'M'+pts.map(([x,y])=>2*x+' '+2*y).join('L')+'Z';
  }).join('')).join('');
}
