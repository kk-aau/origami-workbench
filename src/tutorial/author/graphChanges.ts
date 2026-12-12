import {mapCondition,conditionIds,copyStep} from './commands';
import type {Draft,DraftStep} from './draft';
import type {Destination,Transition} from '../graphFlow';
import type {DynamicSlot} from '../dynamicSlots';
export function referenced(d:Draft,id:string){
 if(!d.flow)return false;
 return d.flow.entryStepId===id||d.flow.transitions.some(t=>t.fromStepId===id||'stepId' in t.to&&t.to.stepId===id||t.onExhausted&&'stepId' in t.onExhausted&&t.onExhausted.stepId===id||t.detectorId===id||t.guard&&conditionIds(t.guard).includes(id))||
 !!d.dynamicSlots?.some(s=>s.moduleId===id||s.stepId===id)||!!d.subflows?.templates.some(t=>t.steps.includes(id));
}
export function protectGraphRemoval(d:Draft,id:string){if(referenced(d,id))throw Error('图流程、模板或动态结果仍引用此项。请先调整入口、路由及结果引用。');}
export function copyFragment(d:Draft,originals:DraftStep[],edges:Transition[],slots:DynamicSlot[]){
 const copies=originals.map(copyStep),steps=new Map(originals.map((s,i)=>[s.id,copies[i].id]));
 const modules=new Map(originals.flatMap((s,i)=>s.modules.map((m,j)=>[m.id,copies[i].modules[j].id] as const))),id=(id:string)=>modules.get(id)??id;
 const results=new Map(slots.map(s=>[s.id,'slot/'+crypto.randomUUID()]));
 for(const s of copies)for(const m of s.modules)m.targetIds=m.targetIds.map(id=>results.get(id)??id);
 const dest=(to:Destination):Destination=>'stepId' in to?{stepId:steps.get(to.stepId)??to.stepId}:to;
 for(const s of slots)(d.dynamicSlots??=[]).push({...s,id:results.get(s.id)!,stepId:steps.get(s.stepId)!,moduleId:id(s.moduleId)});
 for(const t of edges){
   if(!steps.has(t.fromStepId))continue;
   // An outgoing reference beyond the copied fragment needs an explicit new binding.
   if('stepId' in t.to&&!steps.has(t.to.stepId)||t.onExhausted&&'stepId' in t.onExhausted&&!steps.has(t.onExhausted.stepId))continue;
   d.flow!.transitions.push({...t,id:crypto.randomUUID(),fromStepId:steps.get(t.fromStepId)!,to:dest(t.to),...t.onExhausted?{onExhausted:dest(t.onExhausted)}:{},...t.guard?{guard:mapCondition(t.guard,id)}:{},...t.detectorId?{detectorId:id(t.detectorId)}:{}});
 }
 return copies;
}
