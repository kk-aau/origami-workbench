import type {TargetRef,TutorialDocument} from './contracts';
import {isTutorialAuthorInput} from './targets/authorInput';
// A capture listener and the actual command handler must share the native
// event and the document. Neither a timer nor a generic click proves success.
export type StepOutcome=boolean|'fixed-required';
type Start=()=>((success:StepOutcome)=>void)|undefined;
// .128 recorded both the prompt-opening click and the later actual advance.
// Only the first of this exact pair can be satisfied by opening the prompt.
export function expectsFixedPrompt(doc:TutorialDocument,id:string){
  if(doc.steps.find(s=>s.id===id)?.modules.some(m=>m.type==='core.diagramResult'&&m.config.result==='fixed-required'))return true;
  if(doc.flow)return false;
  const index=doc.steps.findIndex(s=>s.id===id);
  const first=doc.steps[index],second=doc.steps[index+1],n=first?.work?.before.stepIndex;
  if(n===undefined||first.work?.after?.stepIndex!==n||second?.work?.before.stepIndex!==n||
    first.documentRef!==second.documentRef||first.work.after.project!==second.work.before.project||
    first.work.after.controls!==second.work.before.controls)return false;
  // Earlier releases sampled the final click before its async calculation
  // had even started. In those files the destination index still reads n.
  const end=second.work.after?.stepIndex;
  if(end!==n&&end!==n+1)return false;
  return [first,second].every(s=>s.workspaceId==='diagram'&&s.modules.some(m=>
    m.type==='core.clickCheck'&&m.targetIds.some(k=>doc.targets.some(t=>t.id===k&&t.locator.anchor==='diagram.step.next'))));
}
// Bound to one active practice entry. A modal owns its launch button while
// it is covering that button. Releasing the port always releases the guard.
type Command='next'|'delete'|'other';
type ResultStart=(event:Event,command:Command)=>ReturnType<Start>;
type Guard={result?:string;animation:boolean;modal:boolean;start?:ResultStart;paperScope?:string;layerAction?:string;holdStep?:boolean};
const guards=new Map<string,Guard>();
export const diagramGuard=(id:string)=>guards.get(id);
export function guardDiagramEntry(id:string,step:TutorialDocument['steps'][number]|undefined,start?:ResultStart,doc?:TutorialDocument){
  if(step?.workspaceId!=='diagram'||step.practice!=='isolated')return ()=>{};
  const result=step?.modules.find(m=>m.type==='core.diagramResult')?.config.result;
  const animation=!!step?.modules.some(m=>m.type==='core.stepAnimation');
  const paperScope=step?.modules.find(m=>m.type==='core.paperScope')?.config.action;
  const layerAction=step?.modules.find(m=>m.type==='core.layerOrder')?.config.action;
  // In a result-driven exercise the drawing's Next button commits geometry.
  // It must not create an extra step while the learner is reading the result.
  // Free practice and explicit author-bound step operations stay available.
  const holdStep=!result&&!step.work&&doc?.steps.some(s=>s.documentRef===id&&s.modules.some(m=>m.type==='core.diagramResult'))&&
    !step.modules.some(m=>m.targetIds.some(key=>doc.targets.some(t=>t.id===key&&String(t.locator.anchor).startsWith('diagram.step.'))));
  if(!animation&&!result&&!paperScope&&!layerAction&&!holdStep)return ()=>{};
  const guard:Guard={result:typeof result==='string'?result:undefined,animation,modal:false,start,holdStep,layerAction:typeof layerAction==='string'?layerAction:undefined,paperScope:typeof paperScope==='string'?paperScope:undefined};
  guards.set(id,guard);
  return ()=>{if(guards.get(id)===guard)guards.delete(id);};
}
export function blockedDiagramCommand(id:string,action:Command){
  const guard=guards.get(id);
  if(!guard)return;
  if(guard.layerAction)return '当前练习在同一折序步骤中完成，请按教学栏的提示继续。';
  if(guard.animation)return '请先从头看完步骤动画，再关闭动画。';
  if(guard.paperScope)return '先按教学提示观察和选择纸面，再绘制折线。';
  if(guard.holdStep)return '本环节无需切换折序步骤，请按底部教学栏的提示继续。';
  if(guard.result==='fixed')return '请先固定教学提示的那一侧。选错时可以重新选面。';
  if(guard.result==='drawn')return '请先完成指定的折线。';
  if(guard.result==='deleted')return action==='delete'?undefined:'请先删除当前步骤，回到上一步。';
  if(action!=='next')return '请按提示点击下一步。';
}
const pending=new WeakMap<Event,{documentRef:string;start:Start}>();
export function isStepCommand(anchor:unknown){
  return anchor==='diagram.step.next'||anchor==='diagram.step.previous'||anchor==='diagram.step.create'||anchor==='diagram.step.delete';
}
// The fixed-side prompt and the navigation bar invoke the same command.
// The transient prompt does not exist yet when a lesson starts.
export function stepCommandTarget(ref:TargetRef){
  if(ref.locator.anchor!=='diagram.step.next'||ref.locator.itemKey!=='fixed-guide')return ref;
  const {itemKey,...locator}=ref.locator;
  return {...ref,locator};
}
export function observeStepCommand(documentRef:string,event:Event,start:Start){
  if(event.isTrusted&&event.type==='click')pending.set(event,{documentRef,start});
}
export function beginStepCommand(documentRef:string,event:Event|undefined,command?:Command):(success:StepOutcome)=>void{
  const row=event&&pending.get(event);
  if(!event||row&&row.documentRef!==documentRef)return ()=>{};
  pending.delete(event);
  // Main-canvas steps have no window button listener. Only a real command
  // from this practice can start their receipt. It conveys no UI identity.
  const complete=row?row.start():command&&event.isTrusted&&event.type==='click'&&!isTutorialAuthorInput(event)
    ?guards.get(documentRef)?.start?.(event,command):undefined;
  let done=false;
  return ok=>{
    if(done||!complete)return;
    done=true;
    if(ok)requestAnimationFrame(()=>complete(ok));
    else complete(false);
  };
}
