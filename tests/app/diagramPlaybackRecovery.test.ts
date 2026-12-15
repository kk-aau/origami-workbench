import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,appendDiagramStep,addDiagramBranch} from '../../src/app/diagramProject';
import {diagramBranchNumbering,setDiagramBranchLabels} from '../../src/app/diagramBranches';
import {buildDiagramFold,epsilonFor} from '../../src/core/geometry';
import {computeFlatGeometry} from '../../src/core/flatFold';
import {DiagramPlaybackSequence} from '../../src/app/diagramPlaybackSequence';
import {playbackBreak,playbackEndFailure,preparationFailure} from '../../src/app/diagramPlaybackRecovery';

test('a failed prefix locates the authored branch step, not the later target or another branch',()=>{
 const root=createDiagramProject(blankDoc('演示分支',100,100)),other=appendDiagramStep(root);
 const branch=addDiagramBranch(other,root.activeStepId);
 const named=setDiagramBranchLabels(branch,root.activeStepId,'custom',{[other.activeStepId]:'左',[branch.activeStepId]:'右'});
 const project=appendDiagramStep(appendDiagramStep(named)),before=project.states[1];
 project.steps[1].pose={sourceStateId:before.id,sourceRevision:before.revision,sourceDoc:before.doc,
  result:computeFlatGeometry(buildDiagramFold(before.doc).graph,epsilonFor(before.doc))};
 project.states[1]={...before,revision:before.revision+1};
 const numbering=diagramBranchNumbering(project),label=(i:number)=>numbering.stepLabels.get(project.steps[i].id)!;
 const snapshot=JSON.stringify(project);
 const session=new DiagramPlaybackSequence(project);
 for(let attempt=0;attempt<2;attempt++){
  assert.throws(()=>session.prepare(3,0),error=>{
   const failure=preparationFailure(error,3,project.steps.length);
   assert.match(failure.message,/操作前 CP 已变化/);
   const point=playbackBreak(project,failure,label)!;
   assert.equal(point.id,branch.activeStepId);assert.equal(point.label,'2右');
   assert.equal(point.next,2);assert.match(point.boundary,/3右.*4右/);
   return true;
  });
 }
 assert.equal(session.prepare(3,3).index,3,'independent playback explicitly selects its own origin');
 assert.equal(JSON.stringify(project),snapshot);
});

test('a service or viewport problem cannot invent a validation breakpoint',()=>{
 const p=createDiagramProject(blankDoc('演示'));
 const label=()=>{throw Error('no step should be labelled');};
 for(const stepIndex of [undefined,-1,1,1.4,NaN]){
  const f=preparationFailure(Object.assign(Error('无法读取演示计算结果。'),{stepIndex}),0,p.steps.length);
  assert.equal(f.kind,'preparation');assert.equal(playbackBreak(p,f,label),undefined);
 }
 assert.equal(playbackBreak(p,{kind:'viewport',index:0,message:'载入失败'},label),undefined);
 assert.equal(playbackBreak(p,null,label),undefined);
 assert.equal(playbackBreak(p,{kind:'step',index:0,message:'本步未完成'},()=> '1')?.next,undefined);
});

test('the actual terminal failure owns its step, with automatic sink phases sharing one source index',()=>{
 const project=appendDiagramStep(createDiagramProject(blankDoc('演示终点')));
 const session=new DiagramPlaybackSequence(project),a=session.prepare(0,0),b=session.prepare(1,0);
 const error=(entry:typeof a,endAngleError:number)=>({...entry,plan:{...entry.plan,animation:{...entry.plan.animation,
  dynamic:{version:1 as const,method:'dynamic' as const,keyframes:[],maxEdgeStrain:0,maxAreaStrain:0,maxAngleError:0,endAngleError,maxFixedDisplacement:0}}}});
 assert.equal(playbackEndFailure(error(a,1),b,.03),undefined);
 assert.equal(playbackEndFailure(a,b,.031)?.index,1);
 assert.equal(playbackEndFailure(error(a,2),error(b,4))?.index,0);
 const second=playbackEndFailure(a,error(b,177.4))!;
 assert.equal(second.index,1);assert.match(second.message,/177.4°/);
 assert.equal(playbackEndFailure(a,error({...b,index:a.index},2))?.index,0);
});
