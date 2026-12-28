import type {Doc,Segment} from '../core/types';
import {diagramFoldStartingFace} from './diagramFoldLink';
import type {DiagramProject,DiagramPose} from './diagramProject';
import {isDiagramCPExistingLine} from './diagramAnnotations';

// IDs of learner-created segments and states change on every attempt. Material
// order is deliberately retained: a stored mesh references its indexed faces.
function edges(rows:readonly Segment[]){
  return rows.map(s=>[s.a,s.b,s.assignment,s.angle,!!s.localCPFrame]);
}
export function tutorialPaper(doc:Doc){
  return [doc.paper.width,doc.paper.height,edges(doc.segments),doc.flatFold??null];
}
export function tutorialPoseKey(pose:DiagramPose){
  const {geometry:g,layers:l}=pose.result;
  if(pose.spatial||pose.paperDeformation||g.status!=='ready'||l.status!=='solved'||l.selfDiagnosis?.status!=='verified')
    throw Error('随课结果要求已确认的平折姿态。');
  return [g.vertices,g.faces,g.startingFace,l.solutionIndex,l.faceOrders,l.constraints,l.relativeConstraints];
}
export function tutorialStepKey(project:DiagramProject,stepId:string,mode:'animation'|'fold'='animation'){
  const index=project.steps.findIndex(s=>s.id===stepId),step=project.steps[index];
  const before=project.states[index],after=project.states[index+1],pose=step?.pose;
  if(!step||!pose||step.beforeId!==before?.id||step.afterId!==after?.id||
     pose.sourceStateId!==before.id||pose.sourceRevision!==before.revision||step.simulationSurface)
    throw Error('当前折序与随课工程来源不一致。');
  const link=step.foldLink,fixed=link?.fixed;
  const lines=(step.annotations??[]).filter(a=>a.kind==='line'&&!isDiagramCPExistingLine(a));
  const timing=lines.map(line=>{
    if(line.kind!=='line')throw Error('折痕记录无效');
    const t=line.animationTiming;
    return [line.a,line.b,line.style,line.foldAction??'fold',line.foldAngle??180,
      line.foldFaces?.slice().sort((a,b)=>a-b),!!line.opensFlatHinge,!!line.sinkFold,
      line.sinkCreases,line.sinkAssignment,t?[lines.findIndex(l=>l.id===t.afterLineId),t.startAfter]:null];
  });
  return JSON.stringify([1,mode,index,tutorialPaper(before.doc),tutorialPaper(after.doc),
    tutorialPoseKey(pose),!!link?.enabled,edges(link?.precreases??[]),
    fixed?[diagramFoldStartingFace(after.doc,fixed),fixed.matrix]:null,
    timing,step.insideReverseSpine]);
}
