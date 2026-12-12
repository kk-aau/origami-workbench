import type {GraphFlow} from './graphFlow';
import type {Fields,Step,TargetRef,Ticket} from './contracts';
import type {Segment} from '../core/types';
import {ringKey} from './targets/cp';

export interface DynamicSlot {id:string;name:string;stepId:string;moduleId:string;output:'new-crease';kind:'collection';memberKind:'edge';workspaceId:'edit';documentRef:string;viewportId:'edit-canvas';missing:'block'}
export interface StrokeReceipt {actionId:string;sourceRevision:string;surfaceRevision:string;lineage:{source:string;pieces:string[]}[];resultRevision:string;epsilon:number;documentRef:string;segments:Lines}
export interface SlotValue {slotId:string;producerStep:string;producerModule:string;visit:number;action:string;before:string;after:string;rows:TargetRef[];sources:{source:string;pieces:string[]}[]}
type Lines=Pick<Segment,'id'|'a'|'b'|'assignment'>[];
export function strokeContributors(fresh:Lines,prior:Lines,c:Fields):Lines{
  const ox=Number(c.x1),oy=Number(c.y1),dx=Number(c.x2)-ox,dy=Number(c.y2)-oy,length=Math.hypot(dx,dy),tol=Number(c.tolerance);
  if(!(length>tol))return [];
  function span(s:Lines[number]){
    const points=[s.a,s.b];if(points.some(([x,y])=>Math.abs((x-ox)*dy-(y-oy)*dx)/length>tol))return;
    return points.map(([x,y])=>((x-ox)*dx+(y-oy)*dy)/length).sort((a,b)=>a-b);
  }
  const old=prior.map(span).filter((x):x is number[]=>!!x);
  const rows=fresh.flatMap(s=>{const r=span(s);if(s.assignment!==c.assignment||!r||r[0]<-tol||r[1]>length+tol||r[1]<=r[0]||old.some(p=>Math.min(p[1],r[1])-Math.max(p[0],r[0])>tol))return [];return [{s,r}];}).sort((a,b)=>a.r[0]-b.r[0]||a.r[1]-b.r[1]);
  if(!rows.length||rows.length>512||new Set(rows.map(row=>row.s.id)).size!==rows.length)return [];
  let end=0;for(const {r} of rows){if(Math.abs(r[0]-end)>tol||r[1]<=end)return [];end=r[1];}
  return end>=length-tol?rows.map(row=>row.s):[];
}
export function checkSlots(slots:unknown):asserts slots is DynamicSlot[]{
 if(!Array.isArray(slots)||slots.length>1000)throw Error('动态槽列表无效或超限');const ids=new Set<string>();
 for(const s of slots)if(!s||typeof s!=='object'||Object.keys(s).some(k=>!['id','name','stepId','moduleId','output','kind','memberKind','workspaceId','documentRef','viewportId','missing'].includes(k))||
  ![s.id,s.name,s.stepId,s.moduleId,s.documentRef].every(x=>typeof x==='string'&&x.trim()&&x.length<=512)||!s.id.startsWith('slot/')||ids.has(s.id)||s.kind!=='collection'||s.memberKind!=='edge'||s.output!=='new-crease'||s.workspaceId!=='edit'||s.viewportId!=='edit-canvas'||s.missing!=='block')throw Error('动态槽身份、来源、类型或缺失策略无效');else ids.add(s.id);
}
export function checkProducers(slots:DynamicSlot[],steps:Step[],refs:TargetRef[]){
 for(const s of slots){const step=steps.find(st=>st.id===s.stepId);if(!step||step.documentRef!==s.documentRef||step.viewportId!==s.viewportId||step.workspaceId!==s.workspaceId||!step.modules.some(m=>m.id===s.moduleId&&m.type==='core.newCrease')||refs.some(t=>t.id===s.id))throw Error('动态槽生产者、类型或作用域不匹配：'+s.name);}
}
/** Explore both availability states. Only the producer's confirmed completion grants its result. */
export function slotPathDiagnostics(flow:GraphFlow,steps:Step[],slots:DynamicSlot[]){
 const exits=new Map<string,GraphFlow['transitions']>();
 for(const edge of flow.transitions){let list=exits.get(edge.fromStepId);if(!list)exits.set(edge.fromStepId,list=[]);list.push(edge);}
 const problems:{stepId:string;moduleId:string;message:string;impossible:boolean}[]=[];
 for(const slot of slots){
   const consumers=steps.flatMap(st=>st.modules.filter(m=>m.targetIds.includes(slot.id)).map(m=>({stepId:st.id,moduleId:m.id})));
   if(!consumers.length)continue;
   const reached=[new Set<string>(),new Set<string>()],todo:[string,boolean][]=[[flow.entryStepId,false]];
   while(todo.length){const [id,has]=todo.pop()!,seen=reached[Number(has)];if(seen.has(id))continue;seen.add(id);
     for(const t of exits.get(id)??[]){const available=has||id===slot.stepId&&t.trigger==='completed';
       for(const dest of [t.to,t.onExhausted])if(dest&&'stepId' in dest)todo.push([dest.stepId,available]);
     }
   }
   for(const c of consumers)if(reached[0].has(c.stepId)){
     const impossible=!reached[1].has(c.stepId);
     problems.push({...c,impossible,message:slot.name+(impossible?' 没有从生产者成功到达此模块的路径':' 在部分路径尚未产生，进入此步时将阻塞并提示返回生产步骤')});
   }
 }
 return problems;
}
export function slotOutput(slot:DynamicSlot,receipt:StrokeReceipt,ticket:Ticket,visit:number):SlotValue{
 if(receipt.documentRef!==ticket.documentRef||!receipt.actionId||!receipt.segments.length||receipt.surfaceRevision!==ticket.revision||receipt.sourceRevision===receipt.resultRevision||!(receipt.epsilon>0))throw Error('新折痕缺少同一练习和提交的修订证明');
 const ids=new Set(receipt.segments.map(s=>s.id)),lineage=receipt.lineage.map(o=>({source:o.source,pieces:o.pieces.filter(id=>ids.has(id))})).filter(o=>o.pieces.length),pieces=lineage.flatMap(o=>o.pieces);
 if(ids.size!==receipt.segments.length||pieces.length!==ids.size||new Set(pieces).size!==ids.size||lineage.some(o=>!o.source))throw Error('实际业务来源不能唯一证明本次新折痕的每一个成员');
 const scope={workspaceId:slot.workspaceId,viewportId:slot.viewportId,documentRef:ticket.documentRef,phase:'main' as const};
 const members:TargetRef[]=receipt.segments.map(s=>({id:'result/'+slot.id+'/'+visit+'/'+s.id,...scope,kind:'edge',locator:{grain:'source',segmentId:s.id,assignment:s.assignment,endpoints:ringKey([s.a,s.b],receipt.epsilon)}}));
 return {slotId:slot.id,producerStep:slot.stepId,producerModule:slot.moduleId,visit,action:receipt.actionId,before:receipt.sourceRevision,after:receipt.resultRevision,sources:lineage,rows:[...members,{id:slot.id,...scope,kind:'collection',locator:{mode:'individual'},members:members.map(m=>m.id)}]};
}
export const acceptsSlot=(type:string)=>['core.highlight','core.text','core.mouseGuide','core.marker','core.mask','core.selectionCheck'].includes(type);
