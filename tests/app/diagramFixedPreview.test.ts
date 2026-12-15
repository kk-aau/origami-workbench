import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {defaultModelView} from '../../src/app/modelViewState';
import {modelProjection} from '../../src/app/modelProjection';
import {prepareDiagramFixedPreview,pickDiagramFoldAnchor,diagramFoldStartingFace,diagramFoldFacesAtPoint} from '../../src/app/diagramFoldLink';
import {computeFlatFold} from '../../src/core/flatFold';
import type {DiagramPose} from '../../src/app/diagramProject';
import type {Point} from '../../src/core/types';

function drawing(folded=false){
  const doc=blankDoc('选面预览',100,100);
  if(folded)doc.segments.push({id:'middle',a:[50,0],b:[50,100],assignment:'V',angle:180});
  const result=computeFlatFold(doc);
  assert.equal(result.geometry.status,'ready');
  const before={doc,id:'cp0',revision:0},after={doc:structuredClone(doc),id:'cp1',revision:1};
  if(!folded)after.doc.segments.push({id:'diagonal',a:[0,0],b:[100,100],assignment:'V',angle:180});
  const pose:DiagramPose={sourceStateId:before.id,sourceRevision:0,sourceDoc:structuredClone(doc),result,view:defaultModelView()};
  return {pose,before,after};
}

test('悬停预测的是折后材料面，点击相同位置得到同一张面，视角切换不改原件',()=>{
  for(const side of ['front','back'] as const)for(const rotation of [0,90,35]){
    const {pose,before,after}=drawing();
    pose.view={...defaultModelView(),side,rotation};
    const initial=structuredClone({pose,before,after});
    const preview=prepareDiagramFixedPreview(pose,before,after);
    const project=modelProjection(pose.result.geometry.vertices,side==='back',rotation).project;
    const indices=([[14,72],[84,19]] as Point[]).map(p=>{
      const point=project(p),face=preview(point);
      assert.equal(face,diagramFoldStartingFace(after.doc,pickDiagramFoldAnchor(pose,point,undefined,before,true)));
      return face;
    });
    assert.equal(new Set(indices).size,2);
    assert.throws(()=>preview(project([50,50])),/折痕|边界/);
    const rounded=project([50.00005,50]);
    assert.throws(()=>preview(rounded,.5),/靠近折痕/);
    assert.ok(Number.isInteger(preview(rounded,0)));
    assert.throws(()=>preview(project([-1,12])),/内部/);
    assert.deepEqual({pose,before,after},initial);
  }
});

test('重合层没有确定次序时不能按显示顺序替用户选定，允许按实际面号指定',()=>{
  const {pose,before,after}=drawing(true);
  pose.result.layers={status:'unknown',message:'尚未确认'};
  const p:Point=[25,40],hits=diagramFoldFacesAtPoint(pose,p,before);
  assert.equal(hits.length,2);
  assert.throws(()=>prepareDiagramFixedPreview(pose,before,after)(p),/层序/);
  assert.throws(()=>pickDiagramFoldAnchor(pose,p,undefined,before,true),/层序/);
  for(const face of hits){
    const picked=pickDiagramFoldAnchor(pose,p,face,before,true);
    assert.equal(diagramFoldStartingFace(after.doc,picked),face);
  }
  assert.throws(()=>pickDiagramFoldAnchor(pose,p,9,before,true),/纸面/);
});

test('改动来源版本或者内容后禁止使用旧姿态预览',()=>{
  const {pose,before,after}=drawing();
  assert.throws(()=>prepareDiagramFixedPreview(pose,{...before,revision:1},after),/来源 CP/);
  assert.throws(()=>prepareDiagramFixedPreview(pose,{...before,doc:after.doc},after),/来源 CP/);
});
