import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,adoptDiagramPose} from '../../src/app/diagramProject';
import {createDiagramSpatialPose,restoreDiagramSpatialLayers} from '../../src/app/diagramSpatialPose';
import {restoreSavedDiagramSnapshot} from '../../src/app/diagramSavedSnapshot';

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
