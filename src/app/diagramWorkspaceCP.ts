import type {Doc,Segment} from '../core/types';
import {normalizeDiagramCP} from './diagramCP';
import {applyDiagramCPEdit,applyReturnedDiagramCP,getDiagramCPEditAccess} from './diagramCPEditing';
import {diagramCPDocumentVersion,drawDiagramCPStroke} from './diagramCPStroke';
import {diagramCPForTransfer} from './diagramEditorCP';
import type {DiagramCPState,DiagramProject,DiagramStep} from './diagramProject';
import type {DiagramFaceSweep} from './diagramFoldTransactions';
import type {DiagramHistory} from './diagramWorkspaceHistory';
import type {CPReturnTarget} from './workspaceFileWindow';

interface Owner {origin?:string|null;generation:number}

export function prepareDiagramCPTransfer(owner:Owner,step:DiagramStep,state:DiagramCPState,stepNumber:string,spatial:boolean){
  const target:CPReturnTarget|undefined=owner.origin?{
    origin:owner.origin,session:crypto.randomUUID(),stepId:step.id,stateId:state.id,revision:state.revision,
    documentVersion:diagramCPDocumentVersion(state.doc),generation:owner.generation,spatial,
    label:'第 '+stepNumber+' 步 · '+(state.id===step.beforeId?'操作前 CP':'操作后 CP'),
  }:undefined;
  return {target,doc:structuredClone(diagramCPForTransfer(state.doc))};
}

/** The caller owns the session and acknowledges it only after commit.
 * Reject a stale owner before asking the UI to finish its pending fields. */
export function receiveDiagramCP(owner:Owner,blocked:boolean,flushAndRead:()=>DiagramProject,target:CPReturnTarget,doc:Doc){
  if(owner.origin!==target.origin||owner.generation!==target.generation)throw Error('来源窗口已切换绘图，修改仍保留在折痕编辑窗口。');
  if(blocked)throw Error('请先完成折序窗口中的当前操作，再应用 CP。');
  const current=flushAndRead(),state=current.states.find(item=>item.id===target.stateId);
  // Undo then editing can reuse a revision. Redo of the original immutable
  // snapshot, unlike an edit on a new branch, retains its document identity.
  if(state&&diagramCPDocumentVersion(state.doc)!==target.documentVersion)
    throw Error('来源 CP 已修改，请从折序重新打开 CP，以免覆盖新修改。');
  const cleaned=normalizeDiagramCP(doc);
  const next=applyReturnedDiagramCP(current,target.stepId,target.stateId,target.revision,cleaned.doc);
  return {project:next,changed:next!==current,warnings:cleaned.warnings};
}

export function changesDiagramCP(stack:readonly DiagramProject[],state:DiagramCPState){
  const previous=stack.at(-1)?.states.find(item=>item.id===state.id);
  return !!previous&&previous.revision!==state.revision;
}

type ScopeOperation=
  | ({type:'scope';sourceRevision:number}&({face:number|null}|DiagramFaceSweep))
  | {type:'sink';checked:boolean;closed?:boolean;sourceRevision:number}
  | {type:'sinkCrease';edge:number;connected?:boolean;sourceRevision:number}
  | {type:'preDraw';checked:boolean;sourceRevision:number}
  | {type:'applyPreDraw';sourceRevision:number}
  | {type:'selectAllPreDraw';sourceRevision:number};
export type CPOperation=
  | {type:'drawLine';stroke:Segment;previous?:string}
  | {type:'edit';doc:Doc}
  | {type:'undo'|'redo';historyVersion:number}
  | ScopeOperation;
export type CPPreviewEdit=CPOperation & {
  stepId:string;stateId:string;revision:number;documentVersion:number;generation:number;request:string;
};
type PreviewDecision=
  | {kind:'scope';state:DiagramCPState;operation:ScopeOperation}
  | {kind:'commit';project:DiagramProject}
  | {kind:'history';direction:'undo'|'redo'};

/** Revision numbers can repeat after undo and divergent edits. A detached
 * window also needs the exact Doc identity and, for history, the stack version. */
export function resolveDiagramCPPreview(current:DiagramProject,history:DiagramHistory,generation:number,stepId:string,
  phase:'before'|'after',edit:CPPreviewEdit,blocked:boolean,scopeReason:()=>string|undefined):PreviewDecision {
  const target=current.steps.find(item=>item.id===stepId);
  if(edit.stepId!==stepId||phase==='after'&&current.activeStepId!==stepId)throw Error('来源步骤已变化。');
  const state=current.states.find(item=>item.id===(phase==='before'?target?.beforeId:target?.afterId));
  if(!state||state.id!==edit.stateId||edit.generation!==generation||state.revision!==edit.revision||diagramCPDocumentVersion(state.doc)!==edit.documentVersion)
    throw Error('来源 CP 已变化，请在最新图上重试。');
  if(blocked)throw Error('请先完成主窗口中的当前操作。');
  if(edit.type==='scope'||edit.type==='sink'||edit.type==='sinkCrease'||edit.type==='preDraw'||edit.type==='applyPreDraw'||edit.type==='selectAllPreDraw'){
    const reason=scopeReason(),source=current.states.find(item=>item.id===target?.beforeId);
    if(reason||!target?.pose||!source||source.revision!==edit.sourceRevision)throw Error(reason||'来源纸面已变化，请重新选面。');
    return {kind:'scope',state,operation:edit};
  }
  if(edit.type==='edit'||edit.type==='drawLine'){
    const doc=edit.type==='drawLine'?drawDiagramCPStroke(state.doc,edit.stroke):edit.doc;
    // The linked after-CP adoption path performs its own normalization.
    const prepared=phase==='after'&&target?.foldLink?.enabled?doc:normalizeDiagramCP(doc).doc;
    return {kind:'commit',project:applyDiagramCPEdit(current,stepId,state.id,prepared)};
  }
  if(edit.type!=='undo'&&edit.type!=='redo')throw Error('无法识别的 CP 操作。');
  const access=getDiagramCPEditAccess(current,stepId,state.id);
  if(!access.editable)throw Error(access.reason);
  if(edit.historyVersion!==history.version||!changesDiagramCP(edit.type==='undo'?history.past:history.future,state))
    throw Error('此 CP 的编辑历史已变化。');
  return {kind:'history',direction:edit.type};
}
