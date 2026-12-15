import type {XYPosition} from '@xyflow/react';

export const gridSize=16;
export const cardWidth=202;
export type PalettePoint=XYPosition & {type:string;label:string};
export type PaletteAction=(point?:PalettePoint,commit?:boolean)=>void;

// Grab the middle of the header. Body height depends on the number of ports.
export function headerPosition(point:XYPosition,snap:boolean):XYPosition{
  const align=(v:number)=>snap?Math.round(v/gridSize)*gridSize:v;
  return {x:align(point.x-cardWidth/2),y:align(point.y-20)};
}

export function crossedThreshold(start:XYPosition,point:XYPosition){
  return Math.hypot(point.x-start.x,point.y-start.y)>=5;
}
