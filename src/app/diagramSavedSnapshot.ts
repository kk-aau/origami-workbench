import {validateDiagramProject,type DiagramProject,type DiagramStep} from './diagramProject';
import {validDiagramLayerCertificate} from './diagramLayerAnalysis';
import {recoverGeneratedFlatPaperState} from './diagramPaperPose';
import type {DiagramSnapshotValidation} from './diagramSnapshotValidation';

/** Restore authored results, not a new solution of the CP. File structure,
 * material identities, rigid transforms and saved relation consistency are
 * checked; opening does not solve every step again. Physical editing workers
 * still rebuild chronological proof and never inherit proof from here. */
export function restoreSavedDiagramSnapshot(value:unknown,known?:DiagramSnapshotValidation):{project:DiagramProject;archive:unknown;pendingSpatialLayers:boolean;repairedPaperStates:boolean}|undefined {
  if(!value||typeof value!=='object')return;
  const {spatialContactSolutions:archive,...project}=value as Record<string,unknown>;
  validateDiagramProject(project,known);
  let consistent=true,pendingSpatialLayers=false,repairedPaperStates=false;
  function inspect(step:DiagramStep):DiagramStep {
    const paper=step.paperStates,poses=new Set([step.pose,paper?.flat,paper?.spatial,paper?.pulled]);
    for(const pose of poses){
      if(!pose)continue;
      if(pose.spatial&&pose.result.layers.status!=='solved')pendingSpatialLayers=true;
      if(!known?.poses.has(pose)&&!validDiagramLayerCertificate(pose.result,pose))consistent=false;
    }
    const recovered=recoverGeneratedFlatPaperState(step);
    if(recovered){step={...step,paperStates:recovered};repairedPaperStates=true;}
    if(step.processFigures){
      const figures=step.processFigures.map(inspectProject);
      if(figures.some((f,i)=>f!==step.processFigures![i]))step={...step,processFigures:figures};
    }
    return step;
  }
  function inspectProject(current:DiagramProject):DiagramProject {
    const steps=current.steps.map(inspect);
    const branchSteps=current.branchSteps?.map(entry=>{
      const step=inspect(entry.step);
      return step===entry.step?entry:{...entry,step};
    });
    if(steps.some((step,i)=>step!==current.steps[i])||branchSteps?.some((entry,i)=>entry!==current.branchSteps![i]))return {...current,steps,...(branchSteps?{branchSteps}:{})};
    return current;
  }
  if(project.insertion){
    // The full project validator above checked the locked route recursively.
    // Keep its unfinished poses as authored, including parked branches.
    const {spatialContactSolutions:_archive,...original}=project.insertion.original as DiagramProject&{spatialContactSolutions?:unknown};
    project.insertion={...project.insertion,original:inspectProject(original)};
  }
  const restored=inspectProject(project);
  // Ordinary projects retain chronological recovery when spatial depth is
  // missing. A suspended insertion must reopen at the user's diagnostic state.
  return consistent&&(!pendingSpatialLayers||project.insertion)?{project:restored,archive,pendingSpatialLayers,repairedPaperStates}:undefined;
}
