import assert from 'node:assert/strict';
import test from 'node:test';
import {computeFlatFold} from '../../src/core/flatFold';
import type {Segment} from '../../src/core/types';
import {blankDoc} from '../../src/app/state';
import {createDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {adoptDiagramPose,createDiagramProject,exportDiagramProject,importDiagramProject,updateDiagramAnnotations,updateDiagramCP,updateDiagramPoseResult,validateDiagramProject} from '../../src/app/diagramProject';
import {beginDiagramInsertion,finishDiagramInsertion} from '../../src/app/diagramInsertion';
import {updateInsertionDrawingSources} from '../../src/app/diagramInsertionDrawing';
import {moveFoldedVertices} from '../../src/app/foldedVertexEdit';

const mark:Segment={id:'inserted-mark',a:[0,40],b:[100,40],assignment:'F',angle:0};
const hinge:Segment={id:'hinge',a:[50,0],b:[50,100],assignment:'V',angle:65};

test('后续空间折图保留原修订和手绘内容，新已有折痕仍写入回接 CP',()=>{
  const doc=blankDoc('空间接回',100,100);
  doc.segments.push(hinge);
  const project=createDiagramProject(doc),target=project.steps[0],source=project.states[0];
  const {result,spatial}=createDiagramSpatialPose(doc);
  const posed=adoptDiagramPose(project,target.id,source.id,result,undefined,spatial);
  const original=updateDiagramAnnotations(posed,target.id,[{kind:'symbol',id:'symbol',symbol:'fold',position:[15,25],size:20,rotation:0,color:'#445544',width:1}]);
  const old=original.steps[0];
  let draft=beginDiagramInsertion(original,target.id);
  const after=draft.states[1];
  draft=updateDiagramCP(draft,after.id,{...after.doc,segments:[...after.doc.segments,mark]});

  const committed=finishDiagramInsertion(draft),saved=committed.steps.find(s=>s.id===target.id)!;
  const joined=committed.states.find(s=>s.id===saved.beforeId)!;
  assert.ok(joined.doc.segments.some(s=>s.assignment==='F'));
  assert.equal(saved.pose!.sourceStateId,joined.id);
  assert.ok(saved.pose!.sourceRevision<joined.revision);
  assert.equal(saved.pose!.sourceRevision,old.pose!.sourceRevision);
  assert.deepEqual(saved.pose!.sourceDoc,old.pose!.sourceDoc);
  assert.deepEqual(saved.pose!.spatial,old.pose!.spatial);
  assert.deepEqual(saved.annotations,old.annotations);
  assert.doesNotThrow(()=>validateDiagramProject(committed));
  const reopened=importDiagramProject(exportDiagramProject(committed)),restored=reopened.steps.find(s=>s.id===target.id)!;
  assert.ok(reopened.states.find(s=>s.id===restored.beforeId)!.doc.segments.some(s=>s.assignment==='F'));
  assert.equal(restored.pose!.sourceRevision,old.pose!.sourceRevision);
  assert.deepEqual(restored.pose!.sourceDoc,old.pose!.sourceDoc);
  assert.deepEqual(restored.annotations,old.annotations);
});

test('来源 CP 相同的空间快照只更新修订号，继续使用原折图',()=>{
  const doc=blankDoc('空间原图',100,100);
  doc.segments.push(hinge);
  const project=createDiagramProject(doc),source=project.states[0],target=project.steps[0],{result,spatial}=createDiagramSpatialPose(doc);
  const step=adoptDiagramPose(project,target.id,source.id,result,undefined,spatial).steps[0];
  const to={...source,revision:source.revision+1,doc:structuredClone(source.doc)};
  const rebound=updateInsertionDrawingSources(step,new Map([[source.id,{from:source,to}]]));
  assert.equal(rebound.pose!.sourceRevision,to.revision);
  assert.equal(rebound.pose!.spatial,step.pose!.spatial);
  assert.equal(rebound.pose!.result,step.pose!.result);
});

test('二维绘图无法按材料插值，或折角数值已变化时，保留旧图、注释和修订',()=>{
  const doc=blankDoc('旧平面画稿',100,100);
  doc.segments.push({...hinge,angle:180});
  const project=createDiagramProject(doc),source=project.states[0],target=project.steps[0];
  const posed=adoptDiagramPose(project,target.id,source.id,computeFlatFold(doc,undefined,{flatCreases:'marks'}));
  const old=posed.steps[0],moved=moveFoldedVertices(old.pose!.result,{group:[0],selected:[0]},[7,8]);
  const edited=updateDiagramPoseResult(posed,target.id,moved).steps[0];
  const to={...source,revision:source.revision+1,doc:{...doc,segments:[...doc.segments,mark]}};
  assert.equal(updateInsertionDrawingSources(edited,new Map([[source.id,{from:source,to}]])),edited);
  const changed={...to,doc:{...doc,segments:doc.segments.map(s=>s.id===hinge.id?{...s,angle:90}:s)}};
  assert.equal(updateInsertionDrawingSources(old,new Map([[source.id,{from:source,to:changed}]])),old);
});

test('同一步的备用空间画稿也要保留；平整与空间两套标注维持同一历史来源',()=>{
  const doc=blankDoc('备用画稿',100,100);
  doc.segments.push({...hinge,angle:180});
  const project=createDiagramProject(doc),source=project.states[0],target=project.steps[0];
  const flat=adoptDiagramPose(project,target.id,source.id,computeFlatFold(doc,undefined,{flatCreases:'marks'})).steps[0];
  const spatial=createDiagramSpatialPose(doc),saved={...flat, paperStates:{active:'flat' as const,flat:flat.pose!,
    spatial:{...flat.pose!,...spatial},flatAnnotations:[],spatialAnnotations:[]}};
  const to={...source,revision:source.revision+1,doc:{...doc,segments:[...doc.segments,mark]}};
  assert.equal(updateInsertionDrawingSources(saved,new Map([[source.id,{from:source,to}]])),saved);
});
