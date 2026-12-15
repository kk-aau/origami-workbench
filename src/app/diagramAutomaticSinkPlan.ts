import {buildAutomaticSinkPlaybackProject} from './diagramAutomaticSinkPlayback';
import {DiagramFullAnimationSession,type DiagramFullAnimationEntry,type DiagramAnimationBoundary} from './diagramFullAnimation';
import {checkSavedSinkEndpoint,sinkGuidePredecessor} from './diagramSinkTarget';
import type {DiagramPose,DiagramProject} from './diagramProject';
import {automaticSinkGuideDocuments,diagramSinkGuide,type AutomaticSinkPattern} from './diagramSinkGuide';
import {createDiagramSpatialPose} from './diagramSpatialPose';
import {getDiagramSpatialDiagnostic} from './diagramSpatialDiagnostic';

export interface AutomaticSinkPlan {
  project:DiagramProject;
  opening:DiagramFullAnimationEntry;
  closing:DiagramFullAnimationEntry;
}

/** Both fold trajectories must reach their physical endpoints. A valid tray
 * by itself may sit on a different folding branch from the original drawing. */
export function selectAutomaticSinkGuide(source:DiagramProject,index:number,pattern:AutomaticSinkPattern,progress?:(message:string)=>void,
  context?:{working:DiagramProject;leg:number;previous:DiagramAnimationBoundary}):AutomaticSinkPlan {
  const before=source.states[index],after=source.states[index+1],step=source.steps[index];
  if(!step||step.beforeId!==before?.id||step.afterId!==after?.id)throw Error('开放沉折步骤的前后 CP 不完整。');
  let checked:ReturnType<typeof checkSavedSinkEndpoint>;
  progress?.('正在核对已保存的沉折终态纸层…');
  try{checked=checkSavedSinkEndpoint(source,index);}
  catch(error){throw Error('已识别开放沉折。'+(error instanceof Error?error.message:String(error)));}
  let reason='';
  let predecessor:DiagramPose|undefined;
  try{
    for(const {direction,doc} of automaticSinkGuideDocuments(before.doc,after.doc,pattern)){
      progress?.(direction==='preferred'?'正在计算沉口的立体中间姿态…':'正在尝试其他外伸折线方向…');
      try{
        let pose:ReturnType<typeof createDiagramSpatialPose>,inherited:DiagramPose|undefined;
        try{pose=createDiagramSpatialPose(doc);}
        catch(error){
          if(getDiagramSpatialDiagnostic(error)?.kind!=='missing-layer-order')throw error;
          progress?.('正在核对沉折前仍然贴合的纸层…');
          predecessor??=sinkGuidePredecessor(source,index);
          inherited=predecessor;
          pose=createDiagramSpatialPose(doc,0,undefined,inherited);
        }
        const guide={doc,pose};
        const project=buildAutomaticSinkPlaybackProject(source,index,guide);
        // Keep a derived flat ancestor local to this candidate. Restoring the
        // guide across a worker clone must use the same verified history.
        if(inherited&&!project.steps[0].pose)project.steps[0].pose=inherited;
        if(!diagramSinkGuide(project,project.steps[0].id))throw Error('生成的中间姿态无法与原来的沉口对应。');
        // Preserve the real route's history for spatial contact inheritance.
        // Nothing is inserted into the live sequence until both legs pass.
        const first=context?.leg??0;
        const trial=context?{...context.working,
          steps:[...context.working.steps.slice(0,first),...project.steps],
          states:[...context.working.states.slice(0,first),...project.states]}:project;
        const session=new DiagramFullAnimationSession(trial,{previous:context?.previous,checked});
        const report=(leg:number,message:string)=>progress?.((leg===first?'撑开纸层 · ':'向内沉入 · ')+message);
        const opening=session.prepare(first,first,report),closing=session.prepare(first+1,first,report);
        return {project,opening,closing};
      }catch(error){reason=error instanceof Error?error.message:String(error);}
    }
  }catch(error){reason=error instanceof Error?error.message:String(error);}
  throw Error('已识别开放沉折，尚未找到能连续撑开并沉入的三维轨迹。'+reason);
}
