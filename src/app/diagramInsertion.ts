import type {Doc,Segment} from '../core/types';
import {hasMaterialTopology} from '../core/materialTopology';
import {normalizeDiagramCP} from './diagramCP';
import {isDiagramCPExistingLine} from './diagramAnnotations';
import {applyDiagramBasicSettings} from './diagramBasicSettings';
import {projectDiagramBranch,repairDiagramBranchLabels} from './diagramBranches';
import {applyDiagramFoldSegments,diffDiagramFoldCP,intersectDiagramFoldSegments,subtractDiagramFoldSegments} from './diagramFoldLink';
import {prepareDiagramFoldDrawing} from './diagramFoldTransactions';
import {assertDiagramInsertionJoin} from './diagramInsertionJoin';
import {newDiagramInsertionPage,getDiagramStepInitialView,inheritDiagramInsertionSurface,replaceStepStateId,updateDiagramCP,validateDiagramProjectStructure,type DiagramCPState,type DiagramIdFactory,type DiagramPose,type DiagramProject,type DiagramStep} from './diagramProject';
import {diagramReturnAggregationPose,diagramReturnCP} from './diagramReturnStep';
import {getDiagramReturnTarget,syncDiagramReturnLabels} from './diagramReturnReference';
import {updateInsertionDrawingSources} from './diagramInsertionDrawing';

const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b);

function inputPose(route:DiagramProject,index:number):DiagramPose|undefined {
  const boundary=route.states[index],target=route.steps[index],previous=route.steps[index-1];
  const prior=previous&&diagramReturnAggregationPose(previous);
  const archived=diagramReturnAggregationPose(target);
  const fresh=prior&&route.states.some(s=>s.id===prior.sourceStateId&&s.revision===prior.sourceRevision)&&same(prior.sourceDoc,boundary.doc);
  const source=archived?.sourceStateId===boundary.id&&archived.sourceRevision===boundary.revision?archived:fresh?prior:undefined;
  if(!source)return;
  const {hiddenFaces:_hidden,paperDeformation:_drawing,displayOrder:_order,...physical}=source;
  return {...physical,sourceStateId:boundary.id,sourceRevision:boundary.revision,sourceDoc:boundary.doc};
}

/** Isolate the new chain. Its first input shares the source boundary identity,
 * but the user's CP/pose edits cannot write into the saved original project. */
export function beginDiagramInsertion(project:DiagramProject,targetStepId:string,idFactory?:DiagramIdFactory,leafId?:string):DiagramProject {
  if(project.insertion)throw Error('请先完成或取消当前插入。');
  const route=leafId&&project.steps.at(-1)?.id!==leafId?projectDiagramBranch(project,leafId,false):
    project.steps.some(step=>step.id===targetStepId)?project:projectDiagramBranch(project,targetStepId,true);
  const index=route.steps.findIndex(step=>step.id===targetStepId),target=route.steps[index];
  if(!target)throw Error('没有找到要接回的原步骤。');
  const start=route.states[index];
  if(hasMaterialTopology(start.doc))throw Error('这个接入点使用独立材料切口，无法合并插入步骤的历史折痕。');
  const previous=route.steps[index-1];
  const {step,after}=newDiagramInsertionPage(route,start,previous??target,idFactory);
  const boundPose=target.pose?.sourceStateId===start.id&&target.pose.sourceRevision===start.revision;
  if(boundPose||!inheritDiagramInsertionSurface(step,target,previous,start,start)){
    const physical=inputPose(route,index);
    const view=getDiagramStepInitialView({...route,steps:route.steps.map(s=>s===target?{...step,viewMode:'auto'}:s)},step.id);
    if(physical)step.pose={...physical,view};
    else if(index)step.pendingView={side:view.side,rotation:view.rotation};
  }
  const draft:DiagramProject={format:route.format,version:route.version,name:route.name,
    states:[start,after],steps:[step],activeStepId:step.id,
    insertion:{original:project,targetStepId,continuationId:step.id,...(route!==project?{leafId:route.steps.at(-1)!.id}:{})},...(route.basicSettings?{basicSettings:route.basicSettings}:{}),
    ...(route.exportSettings?{exportSettings:route.exportSettings}:{})};
  validateDiagramProjectStructure(draft);
  return draft;
}

function withProjectSettings(draft:DiagramProject):DiagramProject {
  if(!draft.insertion)throw Error('当前未在插入步骤。');
  let original=draft.insertion.original;
  if(draft.basicSettings&&!same(draft.basicSettings,original.basicSettings))original=applyDiagramBasicSettings(original,draft.name,draft.basicSettings);
  if(draft.name!==original.name)original={...original,name:draft.name};
  if(!same(draft.exportSettings,original.exportSettings))original={...original,exportSettings:draft.exportSettings};
  return original;
}

export function cancelDiagramInsertion(draft:DiagramProject):DiagramProject {
  return withProjectSettings(draft);
}

/** A generated landing page is disposable until any part of that drawing or
 * either boundary is edited. Persist the decision together with the draft. */
export function trackDiagramInsertionEdit(current:DiagramProject,next:DiagramProject,preserveGeneratedPage=false):DiagramProject {
  const id=current.insertion?.continuationId;
  if(!id||id!==next.insertion?.continuationId||preserveGeneratedPage)return next;
  const tail=current.steps.at(-1)!,following=next.steps.at(-1)!;
  if(same(tail,following)&&same(current.states.at(-2),next.states.at(-2))&&same(current.states.at(-1),next.states.at(-1)))return next;
  const insertion={...next.insertion};delete insertion.continuationId;
  return {...next,insertion};
}

function onlyInheritedDrawing(step:DiagramStep,before:DiagramCPState,after:DiagramCPState,originalTarget?:DiagramStep,previous?:DiagramStep):boolean {
  // A captured curve can also be the automatic starting picture. Compare its
  // full capture and view so a separately authored or rotated curve survives.
  if(step.simulationSurface){
    const initial={...step};
    if(!inheritDiagramInsertionSurface(initial,originalTarget,previous,before,before)||!same(initial.simulationSurface,step.simulationSurface))return false;
  }
  return !step.title.trim()&&!step.description.trim()&&!step.annotations?.some(a=>!isDiagramCPExistingLine(a))&&
    !step.images?.length&&!step.callouts?.length&&!step.processFigures?.length&&
    !step.foldLink?.precreases?.length&&!step.foldLink?.generated?.length&&!step.foldLink?.fixed&&
    !step.pose?.paperDeformation&&!step.pose?.hiddenFaces?.length&&!step.insideReverseSpine&&step.paperVisible!==false&&
    same(before.doc,after.doc);
}

function materialMarks(doc:Doc):Segment[] {
  return doc.segments.filter(s=>s.assignment!=='A'&&s.assignment!=='B').map(s=>({...s,assignment:'F',angle:0}));
}
function checkPaper(original:Doc,other:Doc){
  if(original===other)return;
  const outline=(doc:Doc)=>({...doc,segments:doc.segments.filter(s=>s.assignment==='B')});
  const a=outline(original),b=outline(other);
  if(!same(a.paper,b.paper)||diffDiagramFoldCP(a,b).length||diffDiagramFoldCP(b,a).length)
    throw Error('纸张尺寸或边界已变化，无法在同一张纸上累积已有折痕。');
}

function insertedMarks(states:DiagramCPState[],original:Doc):Segment[] {
  // Material present before insertion can never become a new historical mark.
  const base={...original,segments:materialMarks(original)};
  let accumulated=base;
  for(const {doc} of states){
    if(hasMaterialTopology(doc))throw Error('插入期间出现独立材料切口，无法合并历史折痕。');
    checkPaper(original,doc);
    const added=diffDiagramFoldCP(accumulated,{...doc,segments:materialMarks(doc)});
    if(added.length)accumulated=applyDiagramFoldSegments(accumulated,added);
  }
  return diffDiagramFoldCP(base,accumulated);
}

function propagate(state:DiagramCPState,marks:Segment[]):DiagramCPState {
  if(!marks.length)return state;
  const doc=state.doc;
  if(hasMaterialTopology(doc))throw Error('后续步骤使用独立材料切口，无法确定新折痕所属的纸面。');
  // An authored mountain, valley, unassigned physical edge or boundary wins
  // even when it occupies only a subspan of a new mark.
  const blockers=doc.segments.filter(s=>s.assignment!=='A').map(s=>({...s,assignment:'F' as const,angle:0}));
  const missing=subtractDiagramFoldSegments({...doc,segments:marks},blockers,false).segments;
  if(!missing.length)return state;
  const cleaned=normalizeDiagramCP(applyDiagramFoldSegments(doc,missing));
  // Auxiliary artwork may be collinear with real material; the solver
  // already treats it as an independent overlay.
  if(cleaned.conflicts&&normalizeDiagramCP({...cleaned.doc,segments:cleaned.doc.segments.filter(s=>s.assignment!=='A')}).conflicts)
    throw Error('新已有折痕与后续 CP 存在重叠冲突，请检查后再完成插入。');
  if(state.revision===Number.MAX_SAFE_INTEGER)throw Error('CP 修订号已超过可保存范围。');
  return {...state,doc:cleaned.doc,revision:state.revision+1};
}

/** All checks and propagation use new records. Failed joins keep both the
 * editable draft and the original route available for correction or cancel. */
export function finishDiagramInsertion(draft:DiagramProject):DiagramProject {
  validateDiagramProjectStructure(draft);
  const restored=withProjectSettings(draft),{targetStepId:targetId,leafId}=draft.insertion!;
  const original=leafId?projectDiagramBranch(restored,leafId,false):restored;
  const index=original.steps.findIndex(step=>step.id===targetId),target=original.steps[index],start=original.states[index];
  let count=draft.steps.length;
  const tail=draft.steps[count-1],beforeTail=draft.states[count-1],afterTail=draft.states[count];
  if(draft.activeStepId!==tail.id)throw Error('请先进入最后一个插入步骤，再完成插入。');
  if(!same(start.doc,draft.states[0].doc))throw Error('插入起点的操作前 CP 已改变，请恢复原起始纸张后再接回。');
  if(draft.insertion?.continuationId===tail.id&&onlyInheritedDrawing(tail,beforeTail,afterTail,
    count===1?target:undefined,count===1?original.steps[index-1]:draft.steps[count-2]))count--;
  if(!count)throw Error('还没有要插入的步骤，请先编辑本步。');
  const last=draft.steps[count-1],returnTarget=getDiagramReturnTarget(draft,last.id);
  if(returnTarget){
    // A bound return symbol performs its CP edit even when finishing directly,
    // without constructing the temporary next page used by regular playback.
    const sourceId=returnTarget.pose?.sourceStateId??returnTarget.simulationSurface?.sourceStateId??returnTarget.beforeId;
    const doc=diagramReturnCP(draft,last,sourceId);
    if(doc!==draft.states[count].doc)draft=updateDiagramCP(draft,last.afterId,doc);
  }
  const endpoint=draft.states[count];
  assertDiagramInsertionJoin(start,endpoint);
  const marks=insertedMarks(draft.states.slice(1,count+1),start.doc);
  const steps=draft.steps.slice(0,count),boundaryId=endpoint.id;
  // Downstream takes its own boundary. A sibling of B still reads A.after.
  const baseEnd={...start,id:boundaryId,revision:Math.max(start.revision,endpoint.revision)};
  let joined=propagate(baseEnd,marks);
  // Preserve revision history if two equivalent CPs have differing metadata
  // or segment identities. Neither origin may claim this version of the CP.
  if(!same(joined.doc,endpoint.doc)&&joined.revision===endpoint.revision){
    if(joined.revision===Number.MAX_SAFE_INTEGER)throw Error('CP 修订号已超过可保存范围。');
    joined={...joined,revision:joined.revision+1};
  }
  const sources=new Map<string,{from:DiagramCPState;to:DiagramCPState}>();
  sources.set(start.id,{from:start,to:joined});
  const updateState=(state:DiagramCPState)=>{
    if(marks.length)checkPaper(start.doc,state.doc);
    const next=propagate(state,marks);
    if(next!==state)sources.set(state.id,{from:state,to:next});
    return next;
  };
  const following=original.steps.slice(index);
  const downstreamStates=original.states.slice(index+1).map(updateState);
  // Follow descendants rather than array order; parked arms are not required
  // to be stored parent-first and their siblings at A must stay untouched.
  const descendants=new Set(following.map(s=>s.id));
  const children=new Map<string,NonNullable<DiagramProject['branchSteps']>>();
  for(const entry of original.branchSteps??[]){
    const list=children.get(entry.parentId)??[];list.push(entry);children.set(entry.parentId,list);
  }
  const pending=[...descendants];
  for(let i=0;i<pending.length;i++)for(const entry of children.get(pending[i])??[]){
    descendants.add(entry.step.id);pending.push(entry.step.id);updateState(entry.after);
  }
  const patchStep=(s:DiagramStep)=>{
    let updated=updateInsertionDrawingSources(s,sources);
    const link=updated.foldLink;
    if(link?.generatedOriginals&&marks.length&&link.generated?.length){
      const underneath=intersectDiagramFoldSegments(start.doc,marks,link.generated);
      const carried=subtractDiagramFoldSegments({...start.doc,segments:underneath},link.generatedOriginals,false).segments;
      if(carried.length)updated={...updated,foldLink:{...link,generatedOriginals:applyDiagramFoldSegments({...start.doc,segments:link.generatedOriginals},carried).segments}};
    }
    if(s!==target)return updated;
    const result=structuredClone(updated);replaceStepStateId(result,start.id,boundaryId);
    return result;
  };
  let next:DiagramProject={...original,states:[...original.states.slice(0,index+1),...draft.states.slice(1,count),joined,...downstreamStates],
    steps:[...original.steps.slice(0,index),...steps,...following.map(patchStep)],activeStepId:targetId};
  // If the final CP is represented differently after the union, an inserted
  // drawing sourced from it also needs a verified rebind.
  if(!same(endpoint,joined)){
    const lastSource=new Map([[endpoint.id,{from:endpoint,to:joined}]]);
    next.steps=next.steps.map((s,i)=>i>=index&&i<index+count?updateInsertionDrawingSources(s,lastSource):s);
  }
  if(original.branchSteps)next.branchSteps=original.branchSteps.map(entry=>!descendants.has(entry.step.id)?entry:
    {...entry,step:patchStep(entry.step),after:sources.get(entry.after.id)?.to??entry.after});
  if(marks.length){
    const byId=new Map(next.states.map(state=>[state.id,state]));
    for(const entry of next.branchSteps??[])byId.set(entry.after.id,entry.after);
    const changedCP=new Set([...sources.values()].filter(({from,to})=>from.doc!==to.doc).map(({to})=>to.id));
    const addVisibleMarks=(step:DiagramStep)=>{
      if(!changedCP.has(step.beforeId)&&!changedCP.has(step.afterId))return step;
      const before=byId.get(step.beforeId)!,after=byId.get(step.afterId)!;
      if(!descendants.has(step.id)||!step.foldLink?.enabled||!step.pose||step.pose.spatial||step.pose.sourceStateId!==before.id||step.pose.sourceRevision!==before.revision)return step;
      // Project only inherited marks, leaving authored operation handles,
      // captions, symbols and their stable IDs untouched even for legacy files.
      const drawing={...step,foldLink:{...step.foldLink,drawingVersion:1 as const}};
      const pair={...next,steps:[drawing],states:[before,after]};
      try{
        const annotations=prepareDiagramFoldDrawing(pair,step.id,undefined,true);
        return same(annotations,step.annotations)?step:{...step,annotations};
      }catch{
        // The CP already contains the marks. Keep the authored illustration
        // when its folded view cannot safely project the updated overlay.
        return step;
      }
    };
    next.steps=next.steps.map(addVisibleMarks);
    if(next.branchSteps)next.branchSteps=next.branchSteps.map(entry=>{
      const step=addVisibleMarks(entry.step);return step===entry.step?entry:{...entry,step};
    });
  }
  if(original.branchOrder)next.branchOrder=original.branchOrder.flatMap(id=>id===targetId?[...steps.map(s=>s.id),id]:[id]);
  repairDiagramBranchLabels(next,{from:targetId,to:steps[0].id});
  next=syncDiagramReturnLabels(next);
  validateDiagramProjectStructure(next);return next;
}
