import {tutorialStepKey} from './tutorialBakeKey';
import {buildDiagramStepAnimation,type DiagramStepAnimationClip} from './diagramStepAnimation';
import type {DiagramProject} from './diagramProject';
import {planDiagramStepPlayback} from '../engine/simStepPlanning';
import type {SimulationStepPlanningResult} from '../engine/simStepPlanningClient';
import {simulationSourceSignature} from '../engine/simLayerOrder';
import {validateSimulationStepAnimation} from '../engine/simStepAnimation';
import {prepareSimulationDocument} from '../engine/simmodel';

export interface TutorialAnimation {
  version:1;
  stepId:string;
  key:string;
  clip:DiagramStepAnimationClip;
  plan:SimulationStepPlanningResult;
  checksum:number;
}

// Detect accidental damage to the authored data, including missing layer rows.
// This is not an authenticity check. The simulator still validates every pose.
function checksum({version,stepId,key,clip,plan}:Omit<TutorialAnimation,'checksum'>){
  const data=JSON.stringify([version,stepId,key,clip,plan]);
  let hash=2166136261;
  for(let i=0;i<data.length;i++)hash=Math.imul(hash^data.charCodeAt(i),16777619);
  return hash>>>0;
}

export function validateTutorialAnimation(project:DiagramProject,stepId:string,value:unknown):value is TutorialAnimation {
  if(!value||typeof value!=='object')return false;
  try{
    const data=value as TutorialAnimation;
    if(data.version!==1||!data.key||data.key!==tutorialStepKey(project,stepId)||checksum(data)!==data.checksum)return false;
    const {clip,plan}=data,animation=plan.animation,timeline=animation.layerTimeline;
    return !!(animation.motion?.phases.length||animation.dynamic?.keyframes.length||animation.flex?.keyframes.length)
      &&!!animation.sourceSignature&&animation.sourceSignature===simulationSourceSignature(plan.fold??clip.fold)
      &&timeline?.[0]?.progress===0&&timeline.at(-1)?.progress===1
      &&timeline.every(frame=>Array.isArray(frame.faceOrders));
  }catch{return false;}
}

/** Authoring only. Preserve the actual plan and contact timeline across JSON. */
export function bakeTutorialAnimation(project:DiagramProject,stepId:string):TutorialAnimation {
  const clip=buildDiagramStepAnimation(project,stepId);
  const plan=planDiagramStepPlayback(clip.fold,clip.animation,undefined,clip);
  const data=recordTutorialAnimation(project,stepId,clip,plan);
  const fold=data.plan.fold??data.clip.fold;
  validateSimulationStepAnimation(data.plan.animation,prepareSimulationDocument(fold).prepared,simulationSourceSignature(fold));
  return data;
}

export function recordTutorialAnimation(project:DiagramProject,stepId:string,clip:DiagramStepAnimationClip,plan:SimulationStepPlanningResult):TutorialAnimation {
  const data:TutorialAnimation=JSON.parse(JSON.stringify({version:1,stepId,key:tutorialStepKey(project,stepId),clip,plan}));
  data.checksum=checksum(data);
  if(!validateTutorialAnimation(project,stepId,data))throw Error('本步缺少完整的折叠路径或层序时间线。');
  return data;
}
