import type {Fields,TargetRef} from '../contracts';

export const coordinateSlots={line:'整条线段',start:'起点',end:'终点',side:'固定侧内点'};
export type CoordinateSlot=keyof typeof coordinateSlots;
export function coordinatesFrom(t:TargetRef,slot:CoordinateSlot):Fields|undefined {
  if(t.workspaceId!=='diagram')return;
  const {shape,points,x,y}=t.locator;
  const raw=t.kind==='region'?points:t.geometryHint?.points??[[x,y]];
  if(!Array.isArray(raw)||!raw.length||raw.length>2||!raw.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))return;
  const [[a,b],[c,d]=[]]=raw as number[][];
  if(slot==='line')return t.kind==='edge'&&raw.length===2?{checkLine:true,x1:a,y1:b,x2:c,y2:d}:undefined;
  if(t.kind==='region'&&slot==='side'&&raw.length===2){
    if(shape==='rectangle')return {checkSide:true,x:a/2+c/2,y:b/2+d/2};
    if(shape==='circle')return {checkSide:true,x:a,y:b};
  }
  if(t.kind!=='point'&&!(t.kind==='region'&&shape==='guide-point'))return;
  return slot==='side'?{checkSide:true,x:a,y:b}:slot==='start'?{checkLine:true,x1:a,y1:b}:{checkLine:true,x2:a,y2:b};
}
