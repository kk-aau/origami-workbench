import type {FlatFoldConflict,FlatFoldResult} from '../core/types';
import type {DiagramProject} from './diagramProject';

export interface DiagramLayerFailure {
  status:Exclude<FlatFoldResult['layers']['status'],'solved'>;
  message:string;
  conflicts?:FlatFoldConflict[];
  selfDiagnosis?:FlatFoldResult['layers']['selfDiagnosis'];
}

/** Only the current branch. Revisions are the same contract used by Next.
 * Do not invalidate an entire tail merely because it follows an edited step. */
export function changedDiagramSources(project:DiagramProject){
  const revisions=new Map(project.states.map(state=>[state.id,state.revision]));
  return project.steps.flatMap(step=>step.pose&&revisions.get(step.pose.sourceStateId)!==step.pose.sourceRevision?[step.id]:[]);
}

export interface DiagramAdvice {
  title:string;
  help:string;
  detail?:string;
  conflicts?:FlatFoldConflict[];
  kind:'source'|'later'|'layers'|'running'|'geometry'|'surface';
}

export function diagramWorkflowAdvice({
  result,stale,running,error,failure,surfaceIssue,geometryFailure,laterCount=0,
}:{
  result?:FlatFoldResult;stale:boolean;running:boolean;error?:string;
  failure?:DiagramLayerFailure;surfaceIssue?:string;geometryFailure?:string;laterCount?:number;
}):DiagramAdvice|undefined{
  if(stale)return {kind:'source',title:'来源 CP 已更改',help:'当前保留旧折图。核对操作前 CP 后重新计算。',detail:geometryFailure};
  if(geometryFailure)return {kind:'geometry',title:'本次折图未生成',help:'请核对当前步骤的 CP 和折痕设置。',detail:geometryFailure};
  if(running)return {kind:'running',title:'正在分析纸层顺序',help:'可以停止分析，保留当前折图。'};
  if(result){
    const layers=failure??result.layers;
    if(layers.status!=='solved'){
      const status=layers.status,diagnosis=layers.selfDiagnosis;
      const conflicts=status==='no-solution'?layers.conflicts:undefined;
      const first=conflicts?.[0];
      const label={
        'no-solution':'未找到层序解',timeout:'层序分析超时',cancelled:'已停止分析',
        unsupported:'暂不支持本次层序分析',unknown:'纸层顺序未确认',error:'层序分析失败',
      }[status];
      const conflict=diagnosis?.status==='conflict'||diagnosis?.status==='error';
      const title=conflict?'层序自检未通过':label;
      const help=first?.kind==='maekawa'?'核对交点周围的山折与谷折。':
        first?.scope==='branch'?'可查看被排除的候选和涉及的纸面。':
        first?'请检查涉及的纸面及上下关系。':
        conflict&&diagnosis.missingPairs>0?`还有 ${diagnosis.missingPairs} 组关系待核对。原有几何已保留。`:
        status==='timeout'||status==='cancelled'?'这次没有得出结论，可重新分析。':
        '请检查折痕和纸面的重叠关系。';
      return {kind:'layers',title,help,detail:error||layers.message,conflicts};
    }
    if(error)return {kind:'layers',title:'本次分析未应用',help:'原有折图和层序已保留。',detail:error};
    if(surfaceIssue)return {kind:'surface',title:'纸面显示未确认',help:'保留当前几何。请核对纸层和可见区域。',detail:surfaceIssue};
  }
  if(laterCount>0)return {kind:'later',title:`后续 ${laterCount} 步的来源 CP 已更改`,help:'这些步骤仍保留原折图，可逐步核对。'};
}
