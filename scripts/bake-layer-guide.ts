import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {importDiagramProject} from '../src/app/diagramProject';
import {applyDiagramLayerSolution,diagramLayerAnalysisKey} from '../src/app/diagramLayerAnalysis';
import {recomputeFlatLayers} from '../src/core/flatFold';
import {DiagramLessonResults,parseTutorialResults,type TutorialLayerCommand} from '../src/app/tutorialResults';

export function bakeLayers(raw:string){
  const source=createHash('sha256').update(raw).digest('hex');
  const recorder=new DiagramLessonResults(source,undefined,true);
  const initial=recorder.restore(importDiagramProject(raw));
  for(const {pose} of initial.steps)if(pose)pose.result=recomputeFlatLayers(pose.result,{solutionIndex:pose.layerSolutionIndex??0},pose.sourceDoc);
  recorder.rememberStart(initial);
  const project=recorder.restore(importDiagramProject(raw));
  const step=project.steps.find(s=>s.id===project.activeStepId)!,pose=step.pose!;
  assert.equal(project.steps.length,2);
  assert.equal(project.steps[1],step);
  assert.deepEqual(pose.result.layers.faceOrder,[1,2,0]);
  const commands:TutorialLayerCommand[]=[{relativeConstraints:[{below:0,above:2}]},{layerAdjustment:{face:2,direction:'top',side:'front'}}];
  for(const command of commands){
    const result=recomputeFlatLayers(pose.result,{...command,solutionIndex:0});
    assert.deepEqual(result.layers.faceOrder,[1,0,2]);
    recorder.rememberLayers(project,command,result);
  }
  const text=recorder.encode();
  const player=new DiagramLessonResults(source,parseTutorialResults(text,source));
  const p=player.restore(importDiagramProject(raw));
  for(const command of commands){
    const result=player.lookupLayers(p,command)!;
    const next=applyDiagramLayerSolution(p,step.id,diagramLayerAnalysisKey(p,step.id)!,result,result.layers.solutionIndex!,'relativeConstraints' in command?command.relativeConstraints:undefined);
    assert.notEqual(next,p);
  }
  return text;
}

