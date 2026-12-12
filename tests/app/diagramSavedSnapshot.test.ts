import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,adoptDiagramPose} from '../../src/app/diagramProject';
import {createDiagramSpatialPose,restoreDiagramSpatialLayers} from '../../src/app/diagramSpatialPose';
import {restoreSavedDiagramSnapshot} from '../../src/app/diagramSavedSnapshot';
import {computeFlatFold} from '../../src/core/flatFold';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {moveFoldedVertices} from '../../src/app/foldedVertexEdit';

function fixture(){
  const doc=blankDoc('保存状态',100,100);doc.segments.push({id:'v',a:[50,0],b:[50,100],assignment:'V',angle:90});
  const project=createDiagramProject(doc),pose=createDiagramSpatialPose(doc);
  return JSON.parse(JSON.stringify(adoptDiagramPose(project,project.activeStepId,project.states[0].id,pose.result,undefined,pose.spatial)));
}
test('opening preserves authored spatial results, camera and overlays without canonicalizing or solving them',()=>{
  const raw=fixture(),before=JSON.stringify(raw),result=restoreSavedDiagramSnapshot(raw);
  assert.ok(result);assert.equal(JSON.stringify(result.project),before);assert.equal(JSON.stringify(raw),before);
  assert.equal(result.archive,undefined);
  const editable=structuredClone(result.project.steps[0].pose!);restoreDiagramSpatialLayers(editable);
  assert.equal(editable.result.layers.status,'solved');assert.equal(JSON.stringify(raw),before);
});
test('missing spatial depth falls back; invalid geometry is rejected even with purported file certificates',()=>{
  const missing=fixture();missing.steps[0].pose.result.layers={status:'unknown',message:'未完成'};
  if(missing.steps[0].paperStates)missing.steps[0].paperStates.spatial=missing.steps[0].pose;
  assert.equal(restoreSavedDiagramSnapshot(missing),undefined);
  const bad=fixture();bad.steps[0].pose.spatial.vertices[0][0]+=5;
  bad.spatialContactSolutions={version:1,prepared:true,canvas:{complete:true}};
  assert.throws(()=>restoreSavedDiagramSnapshot(bad));
});
test('a saved drawing is not a proof allowing a subsequent physical fold to skip contact constraints',()=>{
  const raw=fixture(),loaded=restoreSavedDiagramSnapshot(raw)!.project,pose=structuredClone(loaded.steps[0].pose!);
  // The two faces meet at ninety degrees. Swapping their layer order is not
  // a valid physical operation; reading the picture must not certify it.
  pose.spatial!.layerConstraints=[[0,1,1]];
  assert.throws(()=>restoreDiagramSpatialLayers(pose),/夹角|间距/);
  assert.deepEqual(loaded.steps[0].pose,raw.steps[0].pose);
});

test('an indexed legacy lone rigid pulled cache reopens flat and keeps the same drawing after saving',async()=>{
  const doc=blankDoc('误标的纸面',100,100),project=createDiagramProject(doc);
  const drawing=adoptDiagramPose(project,project.activeStepId,project.states[0].id,computeFlatFold(doc)),step=drawing.steps[0];
  step.paperStates={active:'pulled',pulled:structuredClone(step.pose!)};
  const input=await readIndexedDiagram(await writeIndexedDiagram(drawing)),restored=restoreSavedDiagramSnapshot(input.project)!;
  assert.equal(restored.repairedPaperStates,true);
  assert.equal(input.project.steps[0].paperStates?.active,'pulled');
  const fixed=restored.project.steps[0];
  assert.deepEqual(fixed.pose,input.project.steps[0].pose);assert.deepEqual(fixed.annotations,step.annotations);
  assert.deepEqual(fixed.paperStates,{active:'flat',flat:fixed.pose});
  const reopened=await readIndexedDiagram(await writeIndexedDiagram(restored.project));
  assert.equal(reopened.project.steps[0].paperStates?.active,'flat');
  assert.equal(restoreSavedDiagramSnapshot(reopened.project)?.repairedPaperStates,false);

  // A legacy illustration can lack its pre-drag cache. Its displaced vertex
  // must remain exactly where it was drawn and retain the pulled mode.
  const moved=moveFoldedVertices(step.pose!.result,{group:[0],selected:[0]},[25,25]);
  step.pose={...step.pose!,result:moved};step.paperStates={active:'pulled',pulled:structuredClone(step.pose)};
  const actual=restoreSavedDiagramSnapshot(drawing)!;
  assert.equal(actual.repairedPaperStates,false);
  assert.deepEqual(actual.project.steps[0].paperStates,step.paperStates);
});

test('a hand-moved finite crease tip inside an otherwise rigid face retains its lone pulled cache',()=>{
  const doc=blankDoc('手动移动已有折痕端点',100,100);
  doc.segments.push({id:'finite',a:[20,35],b:[60,35],assignment:'F',angle:0});
  const project=createDiagramProject(doc),result=computeFlatFold(doc,undefined,{flatCreases:'marks'});
  const index=result.geometry.vertices.findIndex(([x,y])=>x===20&&y===35);
  assert.ok(index>=0);assert.ok(result.geometry.faces.every(face=>!face.includes(index)));
  const moved=moveFoldedVertices(result,{group:[index],selected:[index]},[25,40]);
  const drawing=adoptDiagramPose(project,project.activeStepId,project.states[0].id,moved),step=drawing.steps[0];
  step.paperStates={active:'pulled',pulled:structuredClone(step.pose!)};
  const snapshot=restoreSavedDiagramSnapshot(drawing)!;
  assert.equal(snapshot.repairedPaperStates,false);
  assert.equal(snapshot.project.steps[0].paperStates?.active,'pulled');
  assert.deepEqual(snapshot.project.steps[0].pose!.result.geometry.vertices[index],[25,40]);
});
