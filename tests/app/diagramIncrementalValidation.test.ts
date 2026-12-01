import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {createDiagramProject,adoptDiagramPose,addDiagramBranch} from '../../src/app/diagramProject';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {createDiagramSnapshotValidation} from '../../src/app/diagramSnapshotValidation';
import {restoreSavedDiagramSnapshot} from '../../src/app/diagramSavedSnapshot';

async function fixture(){
  const doc=blankDoc('增量验证',100,100);doc.segments.push({id:'v',a:[50,0],b:[50,100],assignment:'V',angle:180});
  let project=createDiagramProject(doc);project=adoptDiagramPose(project,project.activeStepId,project.states[0].id,computeFlatFold(doc));
  project=addDiagramBranch(project,project.steps[0].id);
  return (await readIndexedDiagram(await writeIndexedDiagram(project),false,true,true)).project;
}
async function check(project:Awaited<ReturnType<typeof fixture>>){
  let chunks:number[]=[];const file=await writeIndexedDiagram(project,undefined,stats=>{chunks=stats.validatedChunks;});
  const known=createDiagramSnapshotValidation();
  const loaded=await readIndexedDiagram(file,false,false,false,{chunks:new Set(chunks),remember:known.remember});
  return {project:loaded.project,known,file,chunks};
}
test('unchanged blocks reuse structural validation but CP revisions and branch references still validate',async()=>{
  const original=await fixture();
  const edited={...original,steps:[{...original.steps[0],title:'修改标题'},...original.steps.slice(1)]};
  const next=await check(edited);assert.ok(next.chunks.length);assert.ok(restoreSavedDiagramSnapshot(next.project,next.known));
  assert.equal(next.known.poses.has(next.project.steps[0].pose!),true);
  const doc=structuredClone(original.states[0].doc);doc.name='同修订不同内容';
  const badCP=await check({...edited,states:[{...edited.states[0],doc},...edited.states.slice(1)]});
  assert.throws(()=>restoreSavedDiagramSnapshot(badCP.project,badCP.known),/修订不一致/);
  const badBranch=await check({...edited,branchSteps:edited.branchSteps!.map(b=>({...b,parentId:'missing-parent'}))});
  assert.throws(()=>restoreSavedDiagramSnapshot(badBranch.project,badBranch.known));
});
test('new or altered geometry never inherits an unchanged block validation; foreign containers grant none',async()=>{
  const original=await fixture(),pose=structuredClone(original.steps[0].pose!);
  pose.result.geometry.vertices[0][0]=NaN;
  const edited=await check({...original,steps:[{...original.steps[0],pose},...original.steps.slice(1)]});
  assert.equal(edited.known.poses.has(edited.project.steps[0].pose!),false);
  assert.throws(()=>restoreSavedDiagramSnapshot(edited.project,edited.known));
  const external=await readIndexedDiagram(await writeIndexedDiagram(original));
  let chunks:number[]=[-1];await writeIndexedDiagram(external.project,undefined,stats=>{chunks=stats.validatedChunks;});
  assert.deepEqual(chunks,[]);
});
