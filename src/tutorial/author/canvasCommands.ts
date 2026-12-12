import {copyFragment,protectGraphRemoval} from './graphChanges';
import type {DynamicSlot} from '../dynamicSlots';
import type {Transition} from '../graphFlow';
import {catalog,checkBudget,type Draft,type DraftStep} from './draft';
import {copyStep,removeModule,removeTarget} from './commands';
import type {ComposerNode} from './graph';
import type {Presentation} from './presentation';

export const canvasLayout=(p:Presentation,id?:string)=>id===undefined?p.main:(p.steps[id]??={nodes:{}});
export interface Clipboard {routes?:Transition[];slots?:DynamicSlot[];document:string;step?:string;steps:DraftStep[];modules:DraftStep['modules']}
export function copyNodes(d:Draft,stepId:string|undefined,nodes:ComposerNode[]):Clipboard{
  if(!nodes.length||nodes.some(n=>stepId?!n.moduleId:n.family!=='step'))throw Error('请选择步骤或同一步骤中的功能和检测器');
  const ids=new Set(nodes.map(n=>stepId?n.moduleId:n.stepId));
  return structuredClone({...d.flow&&!stepId?{routes:d.flow.transitions.filter(t=>ids.has(t.fromStepId)),slots:d.dynamicSlots?.filter(s=>ids.has(s.stepId))??[]}: {},document:d.id,step:stepId,steps:stepId?[]:d.steps.filter(s=>ids.has(s.id)),modules:d.steps.find(s=>s.id===stepId)?.modules.filter(m=>ids.has(m.id))??[]});
}
export function pasteNodes(d:Draft,clip:Clipboard,stepId?:string,after?:string){
  if(d.id!==clip.document||stepId!==clip.step)throw Error('请在复制来源的同一画布粘贴');
  if(!stepId){
    const copies=d.flow?copyFragment(d,clip.steps,clip.routes??[],clip.slots??[]):clip.steps.map(copyStep);
    if(copies.some(s=>s.modules.some(m=>m.targetIds.some(id=>!d.targets.some(t=>t.id===id)&&!d.dynamicSlots?.some(t=>t.id===id)))))throw Error('原目标已移除');
    const index=d.steps.findIndex(s=>s.id===after);d.steps.splice(index<0?d.steps.length:index+1,0,...copies);checkBudget(d);return {stepId:copies[0]?.id,moduleId:''};
  }
  const s=d.steps.find(v=>v.id===stepId);if(!s)throw Error('源步骤已移除');
  const copies=copyStep({...s,modules:clip.modules}).modules,available=new Set([...s.modules,...copies].map(m=>m.id));
  for(const m of copies){
    if(m.targetIds.some(id=>!d.targets.some(t=>t.id===id))||m.after&&!available.has(m.after))throw Error('粘贴内容的原引用已移除');
    for(const [key,p] of Object.entries(catalog.registry.get(m.type).properties??{}))if(p.reference==='detector'&&m.config[key]&&!available.has(String(m.config[key])))throw Error('原检测器已移除');
  }
  s.modules.push(...copies);checkBudget(d);return {stepId,moduleId:copies[0]?.id??''};
}
export function deleteNodes(d:Draft,stepId:string|undefined,rows:ComposerNode[]){
  if(rows.some(n=>n.family==='structure'||n.occurrence))throw Error('结构标记和条件树请在步骤完成条件中编辑');
  for(const n of rows){if(n.moduleId)protectGraphRemoval(d,n.moduleId);if(n.family==='step'&&n.stepId)protectGraphRemoval(d,n.stepId);}
  for(const n of rows.filter(n=>n.family==='step')){
    d.steps=d.steps.filter(s=>s.id!==n.stepId);
    if(d.presentation)delete d.presentation.steps[n.stepId!];
  }
  const s=d.steps.find(x=>x.id===stepId);
  if(s){const removing=rows.flatMap(n=>n.moduleId?[n.moduleId]:[]);
    // References between removed modules disappear with the same transaction.
    const retained=s.modules.filter(m=>!removing.includes(m.id));
    for(const id of removing)removeModule({...s,modules:[...retained,s.modules.find(m=>m.id===id)!]},id);
    s.modules=retained;
  }
  for(const n of rows)if(n.targetId)removeTarget(d,n.targetId);
  if(d.presentation){const c=stepId?d.presentation.steps[stepId]:d.presentation.main;if(c)for(const n of rows)delete c.nodes[n.id];}
}
