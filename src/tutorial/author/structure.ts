import {copyFragment,protectGraphRemoval} from './graphChanges';
import {bindRows,copyStep,duplicateModule,mergeNext,move,removeModule,removeTarget,splitStep} from './commands';
import type {AuthorHistory,Draft,Picked} from './draft';

export type StructureCommand=
  |{type:'copy-step'|'delete-step';stepId:string}
  |{type:'move-step';stepId:string;delta:number}
  |{type:'copy-module'|'delete-module'|'split';stepId:string;moduleId:string}
  |{type:'merge';stepId:string;rule:'manual'|'all'|'any'|'sequence'}
  |{type:'remove-target';targetId:string}
  |{type:'rebind-target';stepId:string;targetId:string;rows:Picked[];selected:string};

// Both list and graph resolve identity *inside* the revision-checked transaction.
export function editStructure(d:Draft,cmd:StructureCommand):{stepId?:string;moduleId?:string}{
  if(cmd.type==='remove-target'){removeTarget(d,cmd.targetId);return {};}
  const i=d.steps.findIndex(s=>s.id===cmd.stepId),step=d.steps[i];
  if(!step)throw Error('步骤不存在');
  if(cmd.type==='delete-step')protectGraphRemoval(d,step.id);
  if(cmd.type==='delete-module')protectGraphRemoval(d,cmd.moduleId);
  if(d.flow&&(cmd.type==='split'||cmd.type==='merge'))throw Error('请在图流程内明确拆分步骤并重新连接出口');
  switch(cmd.type){
    case 'copy-step':{
      const copied=d.flow?copyFragment(d,[step],d.flow.transitions,d.dynamicSlots?.filter(s=>s.stepId===step.id)??[])[0]:copyStep(step);d.steps.splice(i+1,0,copied);return {stepId:copied.id,moduleId:''};
    }
    case 'move-step':{
      if(!Number.isSafeInteger(cmd.delta)||!d.steps[i+cmd.delta])throw Error('步骤移动位置无效');
      move(d.steps,i,cmd.delta);return {};
    }
    case 'delete-step':d.steps.splice(i,1);return {stepId:d.steps[i]?.id??d.steps.at(-1)?.id??'',moduleId:''};
    case 'copy-module':return {stepId:step.id,moduleId:duplicateModule(step,cmd.moduleId)};
    case 'delete-module':removeModule(step,cmd.moduleId);return {};
    case 'split':splitStep(d,step.id,cmd.moduleId);return {};
    case 'merge':mergeNext(d,step.id,cmd.rule);return {};
    case 'rebind-target':bindRows(d,step.id,'',cmd.rows,cmd.selected,false,cmd.targetId);return {};
  }
}
export function executeStructure(h:AuthorHistory,revision:number,cmd:StructureCommand){
  h.change(d=>h.select(editStructure(d,cmd)),revision);
}

