import type {Point} from '../core/types';
import {signedFoldAngle} from './foldAngles';

export interface SeamAxisLink {edge:number;driver:number;sign:1|-1}

export function seamAngleBounds(kind:string):Point {
  if(kind==='M')return [-180,0];
  if(kind==='V')return [0,180];
  if(kind==='F'||kind==='U')return [-180,180];
  return [0,0];
}

// A linked bank follows the same physical rotation. Its directed CP hinge
// may face the opposite way, and may already have a different absolute angle.
export function seamAxisRange(kinds:readonly string[],angles:readonly number[],driver:number,links:readonly SeamAxisLink[],driverKind=kinds[driver],changeLinked=false):Point {
  const range=seamAngleBounds(driverKind);
  for(const {edge,sign} of links){
    const ends=seamAngleBounds(changeLinked?'U':kinds[edge]).map(limit=>angles[driver]+sign*(limit-angles[edge]));
    range[0]=Math.max(range[0],Math.min(...ends));
    range[1]=Math.min(range[1],Math.max(...ends));
  }
  return range;
}

function inputDirection(kind:string,angle:number):'M'|'V' {
  return kind==='M'||kind!=='V'&&angle<0?'M':'V';
}

export function seamAxisInput(kinds:readonly string[],angles:readonly number[],driver:number,links:readonly SeamAxisLink[],direction?:'M'|'V') {
  const kind=direction??inputDirection(kinds[driver],angles[driver]);
  const [min,max]=seamAxisRange(kinds,angles,driver,links,kind,!!direction);
  return {min:kind==='M'?-max||0:min,max:kind==='M'?-min||0:max,value:Math.abs(angles[driver])};
}

export function linkedSeamAngle(kind:string,angle:number,delta:number,sign:1|-1) {
  // The caller already bounded the driver by every linked hinge. At a shared
  // endpoint, translating its floating-point angle back can overshoot by a ULP.
  const [low,high]=seamAngleBounds(kind);
  return Math.min(high,Math.max(low,angle+sign*delta));
}

export function setSeamAxisInput(kinds:readonly string[],angles:readonly number[],driver:number,links:readonly SeamAxisLink[],value:number,direction?:'M'|'V') {
  const kind=direction??inputDirection(kinds[driver],angles[driver]);
  const target=signedFoldAngle(kind,value)!;
  const [low,high]=seamAxisRange(kinds,angles,driver,links,kind,!!direction);
  if(!Number.isFinite(target)||target<low||target>high)throw Error('此角度超出转轴及联动折痕的可动范围。');
  const next=[...angles],delta=target-angles[driver];
  next[driver]=target;
  for(const link of links)next[link.edge]=linkedSeamAngle(direction?'U':kinds[link.edge],angles[link.edge],delta,link.sign);
  return next;
}

/** A zero angle has no geometric sign. Retain the user's current choice. */
export function seamResultKinds(kinds:readonly string[],previous:readonly number[],next:readonly number[]):string[] {
  return kinds.map((kind,e)=>previous[e]===next[e]||next[e]===0||kind==='A'||kind==='B'?kind:next[e]<0?'M':'V');
}
