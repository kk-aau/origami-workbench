import {cross,distance,pointOnSegment,segmentIntersection,sub} from '../core/geometry';
import type {Point,Segment} from '../core/types';

interface Route {segment:Segment;fromAngle:number;toAngle:number;viaAngle?:number}

/** Two temporary material hinges for a symmetric 45-degree corner tuck.
 * Work on planarized CP geometry so an old, unbroken spine can match its
 * two differently assigned descendants without depending on segment IDs. */
export function insideReverseAuxiliaryCreases(routes:Route[],eps:number):Segment[]{
  const moving=routes.filter(r=>r.fromAngle!==r.toAngle);
  if(moving.length!==3)return [];
  const tip=moving.find(r=>Math.abs(r.fromAngle)===180&&r.toAngle===-r.fromAngle);
  if(!tip)return [];
  const sides=moving.filter(r=>r.fromAngle===0&&r.toAngle===tip.fromAngle);
  if(sides.length!==2)return [];
  const endAt=(s:Segment,p:Point)=>distance(s.a,p)<=eps?s.b:distance(s.b,p)<=eps?s.a:null;
  const pivot=[tip.segment.a,tip.segment.b].find(p=>sides.every(r=>endAt(r.segment,p)));
  if(!pivot)return [];
  const direction=(p:Point):Point=>{
    const d=sub(p,pivot),length=Math.hypot(...d);
    return [d[0]/length,d[1]/length];
  };
  const axis=direction(endAt(tip.segment,pivot)!);
  const rays=sides.map(r=>direction(endAt(r.segment,pivot)!));
  const dot=(v:Point)=>v[0]*axis[0]+v[1]*axis[1];
  if(rays.some(v=>Math.abs(dot(v)-Math.SQRT1_2)>1e-7)||cross(axis,rays[0])*cross(axis,rays[1])>=0)return [];
  const boundary=routes.filter(r=>r.segment.assignment==='B');
  const onBoundary=(p:Point)=>boundary.some(r=>pointOnSegment(p,r.segment,eps));
  const old=routes.filter(r=>r.fromAngle!==0&&r!==tip);
  if(old.length!==1||old[0].fromAngle!==tip.fromAngle||old[0].toAngle!==tip.fromAngle)return [];
  const baseEnd=endAt(old[0].segment,pivot);
  if(!baseEnd||Math.abs(dot(direction(baseEnd))+1)>1e-8||
    ![baseEnd,...moving.map(r=>endAt(r.segment,pivot)!)].every(onBoundary))return [];
  const reach=2*Math.max(...boundary.flatMap(r=>[distance(pivot,r.segment.a),distance(pivot,r.segment.b)]));
  if(!Number.isFinite(reach)||onBoundary(pivot))return [];
  const result:Segment[]=[];
  for(const sign of [-1,1]){
    const guide:Segment={id:'reverse-guide-'+sign,a:pivot,b:[pivot[0]-sign*reach*axis[1],pivot[1]+sign*reach*axis[0]],assignment:'F',angle:0};
    const hits=boundary.flatMap(r=>{
      const hit=segmentIntersection(guide,r.segment,eps);
      return hit&&hit.t>0?[hit]:[];
    }).sort((a,b)=>a.t-b.t);
    if(!hits.length)return [];
    guide.b=hits[0].point;
    // A ray that runs along or cuts another CP line needs a different mechanism.
    if(routes.some(({segment:s})=>s.assignment!=='B'&&(
      [s.a,s.b].some(p=>distance(p,pivot)>eps&&pointOnSegment(p,guide,eps))||
      (segmentIntersection(guide,s,eps)?.t??0)*distance(guide.a,guide.b)>eps)))return [];
    result.push(guide);
  }
  return result;
}
