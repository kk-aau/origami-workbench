import {validateDiagramProject,type DiagramProject,type DiagramStep} from './diagramProject';
import {validDiagramLayerCertificate} from './diagramLayerAnalysis';
import type {DiagramSnapshotValidation} from './diagramSnapshotValidation';

/** Restore authored results, not a new solution of the CP. File structure,
 * material identities, rigid transforms and saved relation consistency are
 * checked; opening does not solve every step again. Physical editing workers
 * still rebuild chronological proof and never inherit proof from here. */
export function restoreSavedDiagramSnapshot(value:unknown,known?:DiagramSnapshotValidation):{project:DiagramProject;archive:unknown}|undefined {
  if(!value||typeof value!=='object')return;
  const {spatialContactSolutions:archive,...project}=value as Record<string,unknown>;
  validateDiagramProject(project,known);
  if(project.insertion){
    const original=restoreSavedDiagramSnapshot(project.insertion.original,known);
    if(!original)return;
    project.insertion={...project.insertion,original:original.project};
  }
  let complete=true;
  const inspect=(step:DiagramStep)=>{
    const poses=new Set([step.pose,step.paperStates?.flat,step.paperStates?.spatial,step.paperStates?.pulled]);
    for(const pose of poses){
      if(!pose)continue;
      // Unknown flat layers can be prepared on demand as before. A spatial
      // pose without saved depth needs chronological recovery.
      if(pose.spatial&&pose.result.layers.status!=='solved'){complete=false;continue;}
      if(!known?.poses.has(pose)&&!validDiagramLayerCertificate(pose.result,pose))complete=false;
    }
    for(const figure of step.processFigures??[])inspect(figure.steps[0]);
  };
  project.steps.forEach(inspect);project.branchSteps?.forEach(entry=>inspect(entry.step));
  return complete?{project,archive}:undefined;
}
