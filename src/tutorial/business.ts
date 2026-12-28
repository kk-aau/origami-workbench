import type {Fields,Json} from './contracts';
import type {Segment} from '../core/types';
import {isTutorialAuthorInput} from './targets/authorInput';
// Each live workspace supplies read-only business state. A learner gesture captures the
// current subscription before a solver starts; the same callback is retired on step exit.
type Host={read:(key:string,config?:Fields)=>Json|undefined;capabilities:string[]};
const hosts=new Map<string,Host>(),subscriptions=new Map<string,(kind:string,payload:Fields,action:string)=>void>();
export const businessHost=(id:string)=>hosts.get(id);
export function registerBusiness(id:string,host:Host){hosts.set(id,host);return ()=>{if(hosts.get(id)===host)hosts.delete(id);};}
export function subscribeBusiness(id:string,notify:(kind:string,payload:Fields,action:string)=>void){subscriptions.set(id,notify);return ()=>{if(subscriptions.get(id)===notify)subscriptions.delete(id);};}
export function learnerOperation(id:string,event:Event|undefined){
 const send=subscriptions.get(id);if(!send||!event?.isTrusted||!['click','pointerdown','pointerup','mousedown','mouseup','keydown','keyup','change'].includes(event.type)||isTutorialAuthorInput(event))return;
 const action=crypto.randomUUID();return Object.assign((kind:string,payload:Fields={})=>{if(subscriptions.get(id)===send)send(kind,payload,action);},{actionId:action});
}
// A hover cannot be used as a click or as a generic business command.
// The captured subscription expires on step exit, including a replay.
export function learnerPaperHover(id:string,event:PointerEvent,kind:'diagram.surfaceObserved'|'diagram.layersObserved'='diagram.surfaceObserved'){
 const send=subscriptions.get(id);
 if(!send||event.type!=='pointermove'||!event.isTrusted||event.buttons||!event.isPrimary||isTutorialAuthorInput(event))return;
 return (payload:Fields)=>{
   if(subscriptions.get(id)!==send)return false;
   send(kind,payload,crypto.randomUUID());return true;
 };
}
// A detector receives a snapshot, never a writable reference into document history.
export const segmentState=(segments:readonly Segment[])=>segments.map(s=>({id:s.id,a:[...s.a] as Segment['a'],b:[...s.b] as Segment['b'],assignment:s.assignment}));
export function coversStroke(lines:ReturnType<typeof segmentState>,c:Fields){
 const x=Number(c.x1),y=Number(c.y1),dx=Number(c.x2)-x,dy=Number(c.y2)-y,length=Math.hypot(dx,dy),eps=Number(c.tolerance);if(length<=eps)return false;
 const intervals:number[][]=[];
 for(const s of lines){if(s.assignment!==c.assignment)continue;const ends=[s.a,s.b];if(ends.some(([u,v])=>Math.abs((u-x)*dy-(v-y)*dx)/length>eps))continue;
   const span=ends.map(([u,v])=>((u-x)*dx+(v-y)*dy)/length).sort((a,b)=>a-b);
   if(span[0]>=-eps&&span[1]<=length+eps)intervals.push(span);
 }
 intervals.sort((a,b)=>a[0]-b[0]);let end=0;for(const [lo,hi] of intervals){if(lo>end+eps)return false;end=Math.max(end,hi);}return intervals.length>0&&end>=length-eps;
}
