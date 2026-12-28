import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tutorialScenarios} from './tutorial-scenarios';
import {checkDiagramResult,type DiagramResultConfig} from '../src/app/diagramFoldEffectChecks';
import {buildDiagramStepAnimation} from '../src/app/diagramStepAnimation';
import {adoptDiagramPose,advanceDiagramStep,removeDiagramStep} from '../src/app/diagramProject';
import {fixedDiagramCPSelection} from '../src/app/diagramCPSelection';
import {diagramFoldStartingFace} from '../src/app/diagramFoldLink';
import {prepareTutorialFold} from '../src/app/tutorialFold';
import {buildDiagramFold,distance} from '../src/core/geometry';

for(const name of ['fold-effects','stacked-corner']){
  const read=(suffix:string)=>readFileSync(new URL('../src/tutorial/library/guides/'+name+'.'+suffix+'.json',import.meta.url),'utf8');
  const {animations,folds}=await tutorialScenarios('software.'+name,read('project'));
  const solved=folds.map(({project,doc,previous,fixed})=>{
    const next=advanceDiagramStep(project),step=next.steps.at(-1)!;
    const result=prepareTutorialFold(doc,fixed,previous);
    const source=project.states.find(s=>s.id===previous!.sourceStateId)!;
    if(project.steps.at(-1)!.foldLink?.fixed){
      const after=project.states.find(s=>s.id===step.beforeId)!;
      const index=diagramFoldStartingFace(doc,fixed!);
      const viaCP=fixedDiagramCPSelection(previous!,after,{kind:'face',index},diagramFoldStartingFace(source.doc,fixed!),doc,undefined,source);
      assert.equal(diagramFoldStartingFace(doc,viaCP),index);
      assert.deepEqual(prepareTutorialFold(doc,viaCP,previous).geometry.vertices,result.geometry.vertices);
    }
    return adoptDiagramPose(next,step.id,step.beforeId,result);
  });
  const [a,b,c,d]=animations,[one,two,three]=solved;
  const sequence=name==='fold-effects'?[a,one,b,b,c,two,removeDiagramStep(two,two.activeStepId),d,three]:[a,a,b,one,c,c,d,two];
  const checks:DiagramResultConfig[]=[];
  for(const step of JSON.parse(read('tutorial-draft')).draft.steps)for(const m of step.modules)
    if(m.type==='core.diagramResult')checks.push(m.config);
  assert.equal(checks.length,sequence.length);
  checks.forEach((check,i)=>assert.ok(checkDiagramResult(sequence[i],check),name+' '+i+' '+check.result));
  assert.ok(!checkDiagramResult(name==='fold-effects'?two:one,checks.at(-1)!));
  assert.ok(!checkDiagramResult(solved.at(-1)!,checks[name==='fold-effects'?5:3]));
  for(const project of animations){
    const pose=project.steps.at(-1)!.pose!;
    const {fold,initialGeometry}=buildDiagramStepAnimation(project,project.activeStepId);
    const cp=buildDiagramFold(pose.sourceDoc).graph.vertices_coords;
    for(const [i,p] of cp.entries()){
      const j=fold.vertices_coords.findIndex(v=>distance(v,p)<1e-6);
      assert.ok(j>=0&&distance(initialGeometry!.geometry.vertices[j],pose.result.geometry.vertices[i])<1e-6);
    }
  }
  console.log(name,checks.length,'个课程判定通过，核对动画起点',animations.length);
}
