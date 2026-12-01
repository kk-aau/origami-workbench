import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {createDiagramProject,adoptDiagramPose,appendDiagramStep,addDiagramBranch,prepareDiagramFileSteps} from '../../src/app/diagramProject';
import {encodePreparedDiagramFile} from '../../src/app/diagramPreparedFile';

test('owned export preparation releases previous step banks without changing shared-pose branch results',async()=>{
  const doc=blankDoc('共享姿态分支',100,100);doc.segments.push({id:'v',a:[50,0],b:[50,100],assignment:'V',angle:180});
  const root=createDiagramProject(doc),result=computeFlatFold(doc);
  let project=adoptDiagramPose(root,root.activeStepId,root.states[0].id,result);
  project=appendDiagramStep(project);project=addDiagramBranch(project,root.activeStepId);
  const before=JSON.stringify(project),expected=await encodePreparedDiagramFile(project);
  assert.equal(JSON.stringify(project),before,'the ordinary public encoder remains non-mutating');
  const owned=structuredClone(project),previous=[...owned.steps],oldBranches=owned.branchSteps!.map(b=>b.step);
  const prepared=prepareDiagramFileSteps(owned,true);
  assert.equal(owned.steps[0],prepared.project.steps[0]);assert.notEqual(owned.steps[0],previous[0]);
  for(let i=0;i<oldBranches.length;i++){assert.equal(owned.branchSteps![i].step,prepared.project.branchSteps![i].step);assert.notEqual(owned.branchSteps![i].step,oldBranches[i]);}
  const actual=await encodePreparedDiagramFile(structuredClone(project),undefined,true);
  assert.equal(actual.text,expected.text);assert.equal(actual.complete,expected.complete);assert.equal(JSON.stringify(project),before);
});
