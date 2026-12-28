import type {Draft,DraftStep} from './draft';
import {sameFrame,type WorkFrame} from '../workFrames';

const related=(s:DraftStep|undefined,current:DraftStep)=>s?.documentRef===current.documentRef&&s.workspaceId===current.workspaceId;

/** Only adjacent linear steps share a boundary automatically. For a graph,
 * array neighbours need not be connected by a real transition. */
export function bindWorkFrame(draft:Draft,id:string,side:'before'|'after',frame:WorkFrame){
  const index=draft.steps.findIndex(s=>s.id===id),step=draft.steps[index];
  if(!step||frame.workspace!==step.workspaceId)throw Error('当前工程与步骤不符。');
  if(step.resetPractice)throw Error('请先取消进入本步时重置练习。');
  const changed=[step];
  if(side==='before'){
    const prev=draft.steps[index-1];
    if(!draft.flow&&related(prev,step)&&prev.work&&(!prev.work.after||sameFrame(prev.work.after,step.work?.before))){
      prev.work.after=frame;changed.push(prev);
    }
    step.work={...step.work,before:frame};
  }else{
    if(!step.work)throw Error('请先记录操作前状态。');
    const next=draft.steps[index+1];
    if(!draft.flow&&related(next,step)&&!next.resetPractice&&(!next.work||sameFrame(next.work.before,step.work.after)||sameFrame(next.work.before,step.work.before))){
      next.work={...next.work,before:frame};changed.push(next);
    }
    step.work.after=frame;
  }
  step.practice='isolated';
  return changed.map(row=>row.id);
}

export function workDifference(before:WorkFrame,after?:WorkFrame){
  if(!after)return '还未记录操作结果';
  if(after.workspace!==before.workspace)return '已切换工作区';
  const lines:string[]=[];
  if(after.project!==before.project)lines.push('工程已改变');
  if(before.tool!==after.tool)lines.push('切换工具');
  if(before.style!==after.style)lines.push('更改线型');
  if(before.foldAction!==after.foldAction)lines.push('更改折线效果');
  if(before.stepIndex!==after.stepIndex)lines.push('切换折序步骤');
  if(before.comparison!==after.comparison||before.viewportId!==after.viewportId)lines.push('切换视图');
  if(!lines.length&&before.controls!==after.controls)lines.push('工具设置或选区已改变');
  return lines.join(' · ')||'工程和工具状态保持不变';
}
