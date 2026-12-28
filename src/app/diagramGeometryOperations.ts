import type {Doc} from '../core/types';
import {normalizeDiagramCP} from './diagramCP';
import {hasDiagramActiveFoldChanges,chooseDiagramPrecreaseAnchor} from './diagramPrecreaseAdvance';
import {diagramStepLayerPlan,diagramStepLayerPreferences,inheritDiagramFixedAnchor} from './diagramStepInheritance';
import {alignDiagramFoldResult,previewDiagramLineFaces} from './diagramFoldLink';
import {diagnose} from '../core/diagnostics';
import {projectDiagramStepCP,prepareDiagramFoldDrawing,prepareDiagramFoldCPAdoption} from './diagramFoldTransactions';
import {finishDiagramInsertion} from './diagramInsertion';
import type {DiagramProject,DiagramStep,DiagramCPState,DiagramPose} from './diagramProject';
function singleStep(step:DiagramStep,before:DiagramCPState,after:DiagramCPState):DiagramProject {
  return {format:'zhezhi-diagram',version:1,name:'',steps:[step],states:[before,after],activeStepId:step.id};
}
export const diagramGeometryOperations={
  finishInsertion:finishDiagramInsertion,
  previewLineFaces:previewDiagramLineFaces,diagnose:(doc:Doc)=>diagnose(doc),
  normalize:normalizeDiagramCP,activeFold:hasDiagramActiveFoldChanges,
  prepare:(before:Doc|undefined,after:Doc)=>({cleaned:normalizeDiagramCP(after),activeFold:before&&hasDiagramActiveFoldChanges(before,after)}),
  anchor:chooseDiagramPrecreaseAnchor,preferences:diagramStepLayerPreferences,layerPlan:diagramStepLayerPlan,
  fixed:inheritDiagramFixedAnchor,align:alignDiagramFoldResult,project:projectDiagramStepCP,
  refresh:(step:DiagramStep,before:DiagramCPState,after:DiagramCPState,preserve:boolean,drawingPose?:DiagramPose)=>prepareDiagramFoldDrawing(singleStep(step,before,after),step.id,undefined,preserve,drawingPose),
  adoptCP:(step:DiagramStep,before:DiagramCPState,after:DiagramCPState,drawingPose?:DiagramPose)=>prepareDiagramFoldCPAdoption(singleStep(step,before,after),step.id,after.doc,drawingPose),
};
export type DiagramGeometryKind=keyof typeof diagramGeometryOperations;
export type DiagramGeometryArgs<K extends DiagramGeometryKind>=Parameters<typeof diagramGeometryOperations[K]>;
export type DiagramGeometryResult<K extends DiagramGeometryKind>=ReturnType<typeof diagramGeometryOperations[K]>;
