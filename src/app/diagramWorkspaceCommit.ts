import {isDiagramCPExistingLine,type DiagramAnnotation,type DiagramLineAnnotation} from './diagramAnnotations';
import {defaultDiagramFoldLink,reconcileDiagramFoldAnnotations} from './diagramFoldTransactions';
import {isDiagramImageAnnotationVisible} from './diagramImages';
import {trackDiagramInsertionEdit} from './diagramInsertion';
import {isolateDiagramLineEdits} from './diagramLineEditScope';
import type {DiagramLineFaceSelection} from './diagramLinePick';
import {sameDiagramDrawingLines,updateDiagramAnnotations,updateDiagramStepSymbols,type DiagramProject} from './diagramProject';
import {recordDiagramDrawingInk} from './diagramProjectContent';
import {applyDiagramDrawingEdit,refreshChangedViewDrawings} from './diagramProjectPreparation';
import {recordDiagramHistory,type DiagramHistory,type DiagramSettlement,type DiagramTransition} from './diagramWorkspaceHistory';

interface EditOptions {
  history?:boolean;
  settle?:DiagramSettlement;
  ink?:{stepId:string;units:number};
}

/** All incremental edits use this path. A restored file is already prepared
 * for its saved coordinates and must bypass incremental reprojection. */
export function commitDiagramEdit(previous:DiagramProject,history:DiagramHistory,next:DiagramProject,options:EditOptions={}):DiagramTransition|null {
  if(next===previous)return null;
  const {history:record=true,settle,ink}=options;
  if(record&&!settle&&ink)next=recordDiagramDrawingInk(previous,next,ink);
  next=settle==='apply'?refreshChangedViewDrawings(next,previous):applyDiagramDrawingEdit(next,previous);
  next=trackDiagramInsertionEdit(previous,next,settle==='autoNext');
  return {project:next,history:recordDiagramHistory(history,previous,next,record,settle)};
}

interface AnnotationOptions {
  convertedSources?:ReadonlyMap<string,string>;
  selectedLineFaces:DiagramLineFaceSelection;
  scopeAlreadyIsolated?:boolean;
  paperPulled:boolean;
}

/** "annotations" are the resolved handles visible when this gesture began.
 * Hidden physical lines, in contrast, must come from the current project. */
export function prepareDiagramAnnotations(current:DiagramProject,stepId:string,annotations:DiagramAnnotation[],next:DiagramAnnotation[],
  {convertedSources,selectedLineFaces,scopeAlreadyIsolated,paperPulled}:AnnotationOptions):{project:DiagramProject;sink?:'closed'|'open'} {
  const linesUnchanged=sameDiagramDrawingLines(annotations,next);
  if(!convertedSources&&linesUnchanged)return {project:updateDiagramStepSymbols(current,stepId,next)};
  const step=current.steps.find(item=>item.id===stepId)!;
  const old=step.annotations??[],oldIds=new Set(old.map(a=>a.id));
  if(step.paperVisible===false){
    const physical=old.filter(annotation=>!isDiagramImageAnnotationVisible(annotation));
    const artworkIds=new Set(old.filter(isDiagramImageAnnotationVisible).map(annotation=>annotation.id));
    const drawing=next.map(annotation=>annotation.kind==='line'&&(!oldIds.has(annotation.id)||artworkIds.has(annotation.id))?{...annotation,foldFaces:[]}:annotation).filter(isDiagramImageAnnotationVisible);
    return {project:updateDiagramAnnotations(current,stepId,[...physical,...drawing])};
  }
  if(paperPulled&&!linesUnchanged)throw Error('请切回平整状态或立体状态后再添加、修改或删除折痕。');
  const previousF=annotations.filter(isDiagramCPExistingLine);
  if(!convertedSources&&previousF.some(a=>{
    const changed=next.find(item=>item.id===a.id);
    return !changed||changed.kind!=='line'||JSON.stringify([a.a,a.b,a.style,a.foldFaces])!==JSON.stringify([changed.a,changed.b,changed.style,changed.foldFaces]);
  }))throw Error('已有折痕来自操作前 CP；选中后可沿此痕谷折或峰折。修改原折痕请编辑 CP。');

  if(!scopeAlreadyIsolated)next=isolateDiagramLineEdits(annotations,next,selectedLineFaces);
  const settings=step.foldLink??defaultDiagramFoldLink();
  const addedFold=next.some(a=>a.kind==='line'&&(a.style==='valley'||a.style==='mountain')&&!oldIds.has(a.id));
  const addedSinks=next.filter((a):a is DiagramLineAnnotation=>a.kind==='line'&&!!a.sinkFold&&!oldIds.has(a.id));
  if(addedSinks.length&&(!settings.enabled||addedSinks.some(line=>!line.foldFaces?.length)))throw Error('请先在 CP 中选择参与沉折的纸面。');
  const config=addedFold&&!addedSinks.length&&settings.layers==='selected'&&!settings.selectedFaces.length?{...settings,layers:'top' as const}:undefined;
  const linked=(values:DiagramAnnotation[])=>values.filter(a=>a.kind==='line'&&(a.style==='valley'||a.style==='mountain'));
  const styleOnly=!convertedSources&&JSON.stringify(linked(annotations))===JSON.stringify(linked(next))&&JSON.stringify(previousF)!==JSON.stringify(next.filter(isDiagramCPExistingLine));
  const withoutWindows=(values:DiagramAnnotation[])=>values.filter(a=>a.kind!=='symbol'||a.symbol!=='tearWindow');
  const windowOnly=JSON.stringify(withoutWindows(annotations))===JSON.stringify(withoutWindows(next));
  const project=styleOnly||windowOnly?updateDiagramAnnotations(current,stepId,next):reconcileDiagramFoldAnnotations(current,stepId,next,config,convertedSources);
  return {project,sink:!addedSinks.length?undefined:addedSinks.some(line=>line.sinkCreases?.length)?'closed':'open'};
}
