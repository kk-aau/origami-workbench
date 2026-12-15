import type {DiagramProject} from './diagramProject';
import type {DiagramFullAnimationEntry} from './diagramFullAnimation';
import {diagramTargetIssue} from './diagramPlaybackProgress';

export type PlaybackFailure={kind:'step'|'preparation'|'viewport';index:number;message:string};

// The worker has already translated the internal sink legs and origin offset
// into active-route indices. Never infer an offending step from an error text.
export function preparationFailure(error:unknown,target:number,count:number):PlaybackFailure {
 const index=(error as {stepIndex?:number}|null)?.stepIndex;
 const message=error instanceof Error?error.message:'未能生成此步骤。';
 return index!==undefined&&Number.isInteger(index)&&index>=0&&index<count?
  {kind:'step',index,message}:{kind:'preparation',index:target,message};
}

export function playbackEndFailure(opening:DiagramFullAnimationEntry,closing?:DiagramFullAnimationEntry,strain=0):PlaybackFailure|undefined {
 for(const clip of [opening,closing]){
  if(!clip)continue;
  const message=diagramTargetIssue(clip.plan.animation.dynamic?.endAngleError);
  if(message)return {kind:'step',index:clip.index,message};
 }
 if(strain>.03)return {kind:'step',index:(closing??opening).index,message:'纸面在终点仍有过大的变形，已停止连续播放。请检查本步折角与固定纸面。'};
}

export function playbackBreak(project:DiagramProject,failure:PlaybackFailure|null,stepLabel:(index:number)=>string){
 if(failure?.kind!=='step')return;
 const index=failure.index,step=project.steps[index],last=project.steps.length-1;
 if(!step)return;
 const next=index+1;
 return {id:step.id,index,label:stepLabel(index),next:next<=last?next:undefined,
  boundary:next>last?'本步是当前路线的最后一步。':
   (next===last?`第 ${stepLabel(next)} 步`:`第 ${stepLabel(next)} 至第 ${stepLabel(last)} 步`)+'尚未通过本次连续衔接校验。'};
}
