import type {Point} from '../core/types';
import type {Resolution} from './contracts';
import {transform,type Affine} from './targets/shapes';

export type StrokeSample={pointer:Point|null;start:Point|null;cursor:Point|null};
export const idleStroke:StrokeSample={pointer:null,start:null,cursor:null};
export type StrokeCue={hover:boolean;chosen:boolean};
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export function modelPoint(ref:Resolution){
  if(ref.status!=='resolved'||ref.kind!=='point'||ref.geometry.space!=='model')return;
  const matrix=ref.geometry.toClient,point=(ref.geometry.rings as Point[][]|undefined)?.[0]?.[0];
  if(!point||!Array.isArray(matrix)||matrix.length!==6)return;
  return {point,matrix:matrix as unknown as Affine};
}

// Hover is a client-space affordance. Only the workspace's actual pending
// endpoint can produce a chosen cue. Neither signal is a completion event.
export function strokeCue(sample:StrokeSample,ref:Resolution,tolerance:number):StrokeCue|undefined{
  const model=modelPoint(ref);if(!model)return;
  const {point,matrix}=model;
  const hover=!!sample.pointer&&(distance(sample.pointer,transform(point,matrix))<=18||
    !!sample.cursor&&distance(sample.cursor,point)<=1e-6);
  const chosen=!!sample.start&&distance(sample.start,point)<=tolerance;
  return hover||chosen?{hover,chosen}:undefined;
}

/** Keep the authored direction in client space, including rotated and
 * reflected views. Reversing the mouse restores the matching part of the hint. */
export function remainingStroke(a:Point,b:Point,pointer:Point):Point[]{
  const length=distance(a,b);
  if(!Number.isFinite(length)||length<=28||distance(pointer,b)<=18)return [];
  const dx=(b[0]-a[0])/length,dy=(b[1]-a[1])/length;
  const along=(pointer[0]-a[0])*dx+(pointer[1]-a[1])*dy;
  const start=Math.max(0,along)+16;
  if(start>=length-12)return [];
  return [[a[0]+dx*start,a[1]+dy*start],[b[0]-dx*11,b[1]-dy*11]];
}

export function strokeGuide(sample:StrokeSample,targets:readonly Resolution[],points:Point[],tolerance:number){
  if(!targets.length)return;
  const first=modelPoint(targets[0]);
  if(!first||!points.length||targets.some(t=>!modelPoint(t)))return;
  const cues=targets.map(ref=>strokeCue(sample,ref,tolerance));
  const drawing=!!sample.start;
  if(!drawing&&!cues.some(c=>c?.hover))return;
  const start=points[0],end=points[points.length-1];
  // A one-point approach from the toolbar never becomes a drawing stroke.
  if(targets.length===1)return {remaining:[],cues};
  // Preserve authored waypoints. Only shorten the actual two-endpoint stroke.
  if(points.length!==2||targets.length!==2)return {remaining:points,cues};
  // Keep the clearance around the real pointer even if the model snaps
  // onto a nearby angle or the preview renders on the following frame.
  const cursor=sample.pointer;
  const moving=drawing&&cues[0]?.chosen;
  const remaining=moving&&cues[1]?.hover?[]:remainingStroke(start,end,moving&&cursor?cursor:start);
  return {remaining,cues};
}
