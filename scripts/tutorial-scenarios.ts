import type {Doc,Point} from '../src/core/types';
import {normalizeDiagramCP} from '../src/app/diagramCP';
import {setDiagramStartingFace} from '../src/app/diagramFoldSettings';
import {chooseDiagramPrecreaseAnchor,hasDiagramActiveFoldChanges} from '../src/app/diagramPrecreaseAdvance';
import {diagramFoldStartingFace,pickDiagramFoldAnchor,type DiagramFoldAnchor} from '../src/app/diagramFoldLink';
import {changeDiagramFoldLayerScope,reconcileDiagramFoldAnnotations,refreshDiagramFoldDrawing} from '../src/app/diagramFoldTransactions';
import {
  adoptDiagramPose,advanceDiagramStep,getDiagramStepInitialView,importDiagramProject,
  removeDiagramStep,updateDiagramCP,updateDiagramFoldLink,type DiagramPose,type DiagramProject,
} from '../src/app/diagramProject';
import {prepareTutorialFold} from '../src/app/tutorialFold';

type FoldInput={project:DiagramProject,doc:Doc,fixed?:DiagramFoldAnchor,previous?:DiagramPose};

function current(project:DiagramProject){
  const step=project.steps.find(s=>s.id===project.activeStepId)!;
  const before=project.states.find(s=>s.id===step.beforeId)!;
  const after=project.states.find(s=>s.id===step.afterId)!;
  return {step,before,after,pose:step.pose!};
}

function draw(project:DiagramProject,a:Point,b:Point,foldAction:'precrease'|'fold'){
  const {step}=current(project);
  return reconcileDiagramFoldAnnotations(project,step.id,[...step.annotations??[],{
    id:'tutorial-'+step.id,kind:'line',a,b,style:'valley',width:.7,color:'#314b3c',foldAction,
  }],{enabled:true,layers:'all',selectedFaces:[],...step.foldLink});
}

function fix(project:DiagramProject,point:Point){
  const {step,before,after,pose}=current(project);
  const fixed=pickDiagramFoldAnchor(pose,point,undefined,before,true);
  const doc=setDiagramStartingFace(after.doc,diagramFoldStartingFace(after.doc,fixed));
  const next=updateDiagramFoldLink(project,step.id,{...step.foldLink!,fixed});
  return JSON.stringify(doc)===JSON.stringify(after.doc)?next:updateDiagramCP(next,after.id,doc);
}

export async function tutorialScenarios(key:string,projectText:string){
  const initial=importDiagramProject(projectText);
  const {step,before,pose}=current(initial);
  pose.result=prepareTutorialFold(before.doc,undefined,undefined,pose.result.geometry.startingFace);
  const animations:DiagramProject[]=[],folds:FoldInput[]=[];
  function advance(project:DiagramProject){
    const {step,after,pose}=current(project);
    const {doc,changed}=normalizeDiagramCP(after.doc);
    const fixed=step.foldLink?.fixed??(!hasDiagramActiveFoldChanges(pose.sourceDoc,doc)?chooseDiagramPrecreaseAnchor(pose,doc):undefined);
    if(!fixed)throw Error('实际折叠前需要固定纸面');
    folds.push({project,doc,fixed,previous:pose});
    const next=advanceDiagramStep(changed?updateDiagramCP(project,after.id,doc):project);
    const target=current(next).step;
    const result=prepareTutorialFold(doc,fixed,pose);
    return refreshDiagramFoldDrawing(adoptDiagramPose(next,target.id,target.beforeId,result,getDiagramStepInitialView(next,target.id)),target.id);
  }
  if(key==='software.fold-effects'){
    const pre=draw(initial,[0,0],[200,200],'precrease');
    const unfolded=advance(pre);
    const diagonal=draw(unfolded,[0,200],[200,0],'fold');
    const left=fix(diagonal,[40,60]);
    const solved=advance(left);
    const back=removeDiagramStep(solved,solved.activeStepId);
    const right=fix(back,[160,140]);
    advance(right);
    animations.push(pre,diagonal,left,right);
  }else if(key==='software.stacked-corner'){
    const top=pickDiagramFoldAnchor(pose,[130,130],undefined,before,true);
    const selected=changeDiagramFoldLayerScope(initial,step.id,{...step.foldLink!,layers:'selected',selectedFaces:[diagramFoldStartingFace(before.doc,top)]});
    for(const start of [initial,selected]){
      const corner=draw(start,[150,200],[200,150],'fold');
      const anchored=fix(corner,[130,130]);
      advance(anchored);
      animations.push(corner,anchored);
    }
  }else throw Error('未知内置课 '+key);
  return {initial,animations,folds};
}
