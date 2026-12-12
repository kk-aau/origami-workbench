import type {DiagramWorkspaceHandle} from '../DiagramWorkspace';
import type {CPReturnTarget} from '../../app/workspaceFileWindow';
import type {Doc} from '../../core/types';
import {diagramCPForTransfer,prepareDiagramEditorCP} from '../../app/diagramEditorCP';
import {sha} from '../../tutorial/library/repository';
export function transferState(workspace:DiagramWorkspaceHandle,target:CPReturnTarget){
 const p=workspace.capture({flush:false}),step=p?.steps.find(s=>s.id===target.stepId),state=p?.states.find(s=>s.id===target.stateId);
 const phase=step?.beforeId===target.stateId?'before':step?.afterId===target.stateId?'after':undefined;
 if(!phase||!state||state.revision!==target.revision||p?.activeStepId!==target.stepId)throw Error('原步骤或 CP 修订已改变，请重新打开来源');
 return {state,phase} as const;
}
export async function openPracticeCP(workspace:DiagramWorkspaceHandle,target:CPReturnTarget,source:Doc){
 const {state,phase}=transferState(workspace,target),created=prepareDiagramEditorCP(source);
 const sourceHash=await sha(JSON.stringify(source));
 if(sourceHash!==await sha(JSON.stringify(diagramCPForTransfer(state.doc))))throw Error('打开的 CP 与当前来源不一致');
 return {created,proof:{operation:'open',committed:true,phase,sourceState:state.id,sourceRevision:state.revision,sourceHash,destinationHash:await sha(JSON.stringify(created))}};
}
export async function applyPracticeCP(workspace:DiagramWorkspaceHandle,target:CPReturnTarget,doc:Doc){
 const {phase}=transferState(workspace,target),source=diagramCPForTransfer(doc);
 workspace.applyReturnedCP(target,source);
 const current=workspace.capture({flush:false})?.states.find(s=>s.id===target.stateId);
 if(!current||current.revision<=target.revision)throw Error('CP 没有产生可确认的业务修订');
 const hash=await sha(JSON.stringify(current.doc)),sourceHash=await sha(JSON.stringify(source));
 if(sourceHash!==hash)throw Error('返回状态与实际编辑结果不一致，请重新打开源 CP');
 return {operation:'apply',committed:true,phase,sourceHash,destinationHash:hash,destinationState:current.id,destinationRevision:current.revision};
}
