import {type Draft,sameView} from './draft';
import {acceptsSlot,type DynamicSlot} from '../dynamicSlots';
import {scopedSlots} from './subflows';
export function availableSlots(d:Draft,stepId:string):DynamicSlot[]{
 const owner=d.subflows?.templates.find(t=>t.steps.includes(stepId));
 return scopedSlots(d,owner?.id);
}
export function addSlot(d:Draft,stepId:string,moduleId:string){
 const step=d.steps.find(s=>s.id===stepId),m=step?.modules.find(m=>m.id===moduleId);
 if(!d.flow||!step||step.workspaceId!=='edit'||step.viewportId!=='edit-canvas'||m?.type!=='core.newCrease')throw Error('只有图流程的折痕编辑画布新增折痕检测能创建此槽');
 const existing=d.dynamicSlots?.find(s=>s.moduleId===moduleId);if(existing)return existing;
 const s:DynamicSlot={id:'slot/'+crypto.randomUUID(),name:'本次新折痕',workspaceId:'edit',documentRef:step.documentRef,viewportId:'edit-canvas',stepId,moduleId,output:'new-crease',kind:'collection',memberKind:'edge',missing:'block'};
 (d.dynamicSlots??=[]).push(s);return s;
}
export function bindSlot(d:Draft,stepId:string,moduleId:string,slotId:string){
 const slot=availableSlots(d,stepId).find(s=>s.id===slotId),step=d.steps.find(s=>s.id===stepId),m=step?.modules.find(m=>m.id===moduleId);
 if(!d.flow||!slot||!step||!sameView(slot,step)||!m||!acceptsSlot(m.type)||slot.stepId===step.id)throw Error('此模块不能消费所选结果或属于其他视口');
 if(!m.targetIds.includes(slotId))m.targetIds.push(slotId);
}
