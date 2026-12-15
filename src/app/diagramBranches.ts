import type {DiagramProject} from './diagramProject';
import {diagramBranchNumbering,validateDiagramBranchLabels,type DiagramBranchLabelMode} from './diagramBranchTree';
import {syncDiagramReturnLabels} from './diagramReturnReference';

export * from './diagramBranchTree';

export function setDiagramBranchLabels(project:DiagramProject,parentStepId:string,mode:DiagramBranchLabelMode,labels?:Readonly<Record<string,string>>):DiagramProject{
  const fork=diagramBranchNumbering(project).forks.get(parentStepId);
  if(!fork)throw Error('请选择具有两条或更多路线的分叉步骤。');
  const settings=new Map(Object.entries(project.branchLabels??{}));
  if(mode==='upper')settings.delete(parentStepId);
  else settings.set(parentStepId,mode==='custom'?{mode,labels:Object.fromEntries(Object.entries(labels??{}).map(([id,label])=>[id,label.trim()]))}:{mode});
  const result:DiagramProject={...project,branchLabels:Object.fromEntries(settings)};
  validateDiagramBranchLabels(result);
  if(!settings.size)delete result.branchLabels;
  return syncDiagramReturnLabels(result);
}
