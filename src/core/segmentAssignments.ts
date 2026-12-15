import {defaultAngle,type Segment,type Assignment} from './types';

export function assign(segments:Segment[], ids:Set<string>, type:Assignment):Segment[] {
  return segments.map(s=>{
    if(!ids.has(s.id)||s.assignment===type)return s;
    const wasFold=s.assignment==='M'||s.assignment==='V';
    const magnitude=wasFold?(s.angle===null?null:Math.abs(s.angle)):180;
    return {...s,assignment:type,angle:type==='M'?(magnitude===null?null:-magnitude):type==='V'?magnitude:defaultAngle(type)};
  });
}
export function swap(segments:Segment[],ids:Set<string>):Segment[] {
  return segments.map(s=>ids.has(s.id)&&(s.assignment==='M'||s.assignment==='V')?{...s,assignment:s.assignment==='M'?'V':'M',angle:s.angle===null?null:-s.angle}:s);
}
