import type {Step} from '../../tutorial/contracts';
import type {FlowRuntime} from '../../tutorial/runtime';
import {sameFrame} from '../../tutorial/workFrames';

type Arrival=FlowRuntime['snapshot']['arrival'];
export function practiceRecovery(step:Step,last:Step|undefined,arrival:Arrival,singleLinear:boolean,sameBusinessStep:boolean){
  if(step.resetPractice)return last?'snapshot':'keep';
  if(!step.work)return 'keep';
  const continuous=sameFrame(last?.work?.after,step.work.before);
  if(!singleLinear){
    // Live graph outputs and transferred CPs must retain the learner's IDs.
    return step.navigation!=='learner'&&last&&!continuous?'controls':'keep';
  }
  // Initial load (including resume/debug) already mounted this before frame.
  if(!arrival)return 'keep';
  // A new diagram step has fresh learner step/CP IDs even when the author's
  // adjacent hashes match. Rebind before resolving the new step's targets.
  if(arrival!=='completed'||!sameBusinessStep)return 'before';
  // Within a step the learner owns the drawing and fixed-face choice. Never
  // replace them with the author's unobserved edits or interrupt a live stroke.
  if(continuous&&last?.modules.some(m=>m.type==='core.diagramLineStart')&&
     step.modules.some(m=>m.type==='core.diagramLine'))return 'keep';
  return 'controls';
}
