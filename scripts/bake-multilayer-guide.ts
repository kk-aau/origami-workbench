import {createHash} from 'node:crypto';
import {normalizeDiagramCP} from '../src/app/diagramCP';
import {setDiagramStartingFace} from '../src/app/diagramFoldSettings';
import {diagramFoldStartingFace,pickDiagramFoldAnchor} from '../src/app/diagramFoldLink';
import {changeDiagramFoldLayerScope,reconcileDiagramFoldAnnotations} from '../src/app/diagramFoldTransactions';
import {importDiagramProject,updateDiagramCP,updateDiagramFoldLink,type DiagramProject} from '../src/app/diagramProject';
import {prepareTutorialFold} from '../src/app/tutorialFold';
import {bakeTutorialAnimation} from '../src/app/tutorialAnimation';
import {DiagramLessonResults} from '../src/app/tutorialResults';
import {recomputeFlatLayers} from '../src/core/flatFold';

export function lesson4Transitions(project:DiagramProject){
  const [first,step]=project.steps,pose=step.pose!;
  project={...project,activeStepId:step.id};
  const before=project.states.find(s=>s.id===step.beforeId)!;
  const scope={...step.foldLink!,layers:'selected' as const,selectedFaces:[0,2]};
  const selected=changeDiagramFoldLayerScope(project,step.id,scope);
  const drawn=reconcileDiagramFoldAnnotations(selected,step.id,[{
    id:'lesson4-valley',kind:'line',a:[100,100],b:[100,200],style:'valley',width:.7,color:'#314b3c',foldAction:'fold',
  }],scope);
  const after=drawn.states.find(s=>s.id===step.afterId)!;
  const fixed=pickDiagramFoldAnchor(pose,[60,180],undefined,before,true);
  const target=setDiagramStartingFace(after.doc,diagramFoldStartingFace(after.doc,fixed));
  const next=updateDiagramFoldLink(drawn,step.id,{...drawn.steps[1].foldLink!,fixed});
  const anchored=JSON.stringify(target)===JSON.stringify(after.doc)?next:updateDiagramCP(next,after.id,target);
  const {doc}=normalizeDiagramCP(target);
  return {origin:{...project,activeStepId:first.id},selected,drawn,anchored,fixed,doc,pose};
}

export function bakeMultilayer(raw:string):string{
  const source=createHash('sha256').update(raw).digest('hex');
  const recorder=new DiagramLessonResults(source,undefined,true);
  const initial=recorder.restore(importDiagramProject(raw));
  for(const {pose} of initial.steps)if(pose)pose.result=recomputeFlatLayers(pose.result,{solutionIndex:pose.layerSolutionIndex??0},pose.sourceDoc);
  recorder.rememberStart(initial);
  const {origin,drawn,anchored,fixed,doc,pose}=lesson4Transitions(recorder.restore(importDiagramProject(raw)));
  recorder.rememberFold(recorder.lookup(anchored,doc)!.key,doc,prepareTutorialFold(doc,fixed,pose));
  for(const p of [drawn,anchored,origin])recorder.rememberAnimation(bakeTutorialAnimation(p,p.activeStepId));
  return recorder.encode();
}
