import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import type {Doc,Segment} from '../../src/core/types';
import {computeFlatFold} from '../../src/core/flatFold';
import {addDiagramBranch,adoptDiagramPose,advanceDiagramStep,createDiagramProject,exportDiagramProject,importDiagramProject,selectDiagramBranchStep,updateDiagramCP,updateDiagramPoseResult,updateDiagramStep,validateDiagramProject} from '../../src/app/diagramProject';
import {moveFoldedVertices} from '../../src/app/foldedVertexEdit';
import {recordDiagramPaperPull} from '../../src/app/diagramPaperState';
import {buildDiagramPoseFold} from '../../src/app/diagramFoldGeometry';
import {beginDiagramInsertion,cancelDiagramInsertion,finishDiagramInsertion,trackDiagramInsertionEdit} from '../../src/app/diagramInsertion';
import {readIndexedDiagram,writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {subtractDiagramFoldSegments} from '../../src/app/diagramFoldLink';

const mark:Segment={id:'new',assignment:'F',angle:0,a:[0,50],b:[100,50]};
function withMark(doc:Doc,line=mark):Doc{return {...doc,segments:[...doc.segments,line]};}
function covered(doc:Doc,line:Segment):boolean {
  return !subtractDiagramFoldSegments({...doc,segments:[line]},doc.segments).segments.length;
}
function chain(){
  let serial=0;const ids=()=>String(++serial),a=createDiagramProject(blankDoc('测试',100,100),ids);
  const b=advanceDiagramStep(a,ids),c=advanceDiagramStep(b,ids);
  const original=updateDiagramStep(c,b.activeStepId,{title:'保留原 B',description:'原来的操作'});
  return {original,ids,b:b.activeStepId};
}

test('multi-step insert collects a transient physical fold even after deletion, preserves B and prioritizes later active segments',()=>{
  const {original,ids,b}=chain(),half:Segment={...mark,id:'owned',b:[50,50],assignment:'V',angle:180};
  const source=updateDiagramCP(original,original.states[2].id,withMark(original.states[2].doc,half));
  const before=structuredClone(source);
  let draft=beginDiagramInsertion(source,b,ids);
  assert.equal(draft.steps.length,1);
  assert.equal(draft.steps[0].title,'');
  draft=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc,{...mark,assignment:'M',angle:-180}));
  draft=advanceDiagramStep(draft,ids);
  draft=trackDiagramInsertionEdit(draft,updateDiagramCP(draft,draft.states[2].id,source.states[1].doc));
  const result=finishDiagramInsertion(draft);
  validateDiagramProject(result);
  assert.deepEqual(source,before);
  assert.deepEqual(result.steps.map(s=>s.id),[source.steps[0].id,...draft.steps.map(s=>s.id),b,source.steps[2].id]);
  assert.equal(result.activeStepId,b);
  assert.equal(result.steps[3].description,'原来的操作');
  assert.equal(result.states[1],source.states[1]);
  assert.ok(covered(result.states[3].doc,mark));
  assert.ok(covered(result.states[4].doc,half));
  assert.ok(covered(result.states[4].doc,{...mark,a:[50,50]}));
  assert.ok(covered(result.states[5].doc,mark));
});

test('saved drafts can cancel or finish, including a route different from the opening selection',async()=>{
  const {original,ids,b}=chain();
  const branched=addDiagramBranch(original,original.steps[0].id,ids),sibling=branched.activeStepId;
  const parked=selectDiagramBranchStep(branched,b),draft=beginDiagramInsertion(parked,sibling,ids,sibling);
  const changed=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc));
  const file=await readIndexedDiagram(await writeIndexedDiagram(changed));
  for(const restored of [importDiagramProject(exportDiagramProject(changed)),file.project]){
    const cancel=cancelDiagramInsertion(restored);
    assert.equal(cancel.activeStepId,b);
    assert.deepEqual(cancel,parked);
    const committed=finishDiagramInsertion(restored);
    assert.equal(committed.activeStepId,sibling);
    const old=selectDiagramBranchStep(committed,b);
    assert.ok(old.states.every(s=>!covered(s.doc,mark)));
    assert.ok(covered(committed.states.at(-1)!.doc,mark));
  }
});

test('empty automatically appended continuation is omitted, a view-only authored page survives',()=>{
  const {original,ids,b}=chain();
  let draft=beginDiagramInsertion(original,b,ids);
  draft=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc));
  const next=advanceDiagramStep(draft,ids),tail=next.steps.at(-1)!;
  assert.equal(finishDiagramInsertion(next).steps.length,original.steps.length+1);
  const rotated=trackDiagramInsertionEdit(next,{...next,steps:[next.steps[0],{...tail,canvas:{...tail.canvas!,drawingRotation:90}}]});
  assert.equal(finishDiagramInsertion(rotated).steps.length,original.steps.length+2);
});

test('rebases B current paper snapshot onto its before CP without copying B drawing properties into the draft',()=>{
  const {original,ids,b}=chain(),start=original.states[1];
  const posed=adoptDiagramPose(original,b,start.id,computeFlatFold(start.doc,undefined,{flatCreases:'marks'}));
  const target=posed.steps[1],drawn={...posed,steps:posed.steps.map(s=>s!==target?s:{...s,pose:{...s.pose!,hiddenFaces:[0]}})};
  let draft=beginDiagramInsertion(drawn,b,ids);
  assert.equal(draft.steps[0].pose?.hiddenFaces,undefined);
  draft=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc));
  const result=finishDiagramInsertion(draft),saved=result.steps.find(s=>s.id===b)!,state=result.states.find(s=>s.id===saved.beforeId)!;
  assert.deepEqual(saved.pose!.hiddenFaces,[0]);
  assert.equal(saved.pose!.sourceRevision,state.revision);
  assert.deepEqual(saved.pose!.sourceDoc,state.doc);
  assert.ok(covered(saved.pose!.sourceDoc,mark));
});

test('failure preserves the draft, nested sessions and nonmatching physical endpoints cannot commit',()=>{
  const {original,ids,b}=chain(),draft=beginDiagramInsertion(original,b,ids);
  assert.throws(()=>beginDiagramInsertion(draft,draft.activeStepId),/完成或取消/);
  const active=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc,{...mark,assignment:'M',angle:-180}));
  assert.throws(()=>finishDiagramInsertion(active),/方向或折角/);
  assert.equal(cancelDiagramInsertion(active),original);
  assert.throws(()=>validateDiagramProject({...draft,insertion:{...draft.insertion!,original:draft}}),/嵌套/);
});

test('B keeps its illustration-only pulled corner, and a dormant mark is projected onto its real and drawn paper',()=>{
  const {original,ids,b}=chain(),start=original.states[1];
  const posed=adoptDiagramPose(original,b,start.id,computeFlatFold(start.doc,undefined,{flatCreases:'marks'}));
  const old=posed.steps[1].pose!,cp=buildDiagramPoseFold(old).graph;
  const corner=cp.vertices_coords.findIndex(p=>p[0]===100&&p[1]===0);
  const dragged=moveFoldedVertices(old.result,{group:[corner],selected:[corner]},[112,-9]);
  const drawn=recordDiagramPaperPull(updateDiagramPoseResult(posed,b,dragged),b,old);
  let draft=beginDiagramInsertion(drawn,b,ids);
  assert.deepEqual(draft.steps[0].pose!.result.geometry.vertices,old.result.geometry.vertices);
  assert.equal(draft.steps[0].paperStates,undefined);
  assert.equal(draft.steps[0].foldLink?.fixed,undefined);
  draft=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc));
  const result=finishDiagramInsertion(draft),saved=result.steps.find(s=>s.id===b)!;
  assert.equal(saved.paperStates?.active,'pulled');
  assert.ok(saved.pose!.result.geometry.vertices.some(p=>p[0]===112&&p[1]===-9));
  assert.ok(!saved.paperStates!.flat!.result.geometry.vertices.some(p=>p[0]===112));
  assert.ok(covered(saved.pose!.sourceDoc,mark));
  validateDiagramProject(result);
});

test('propagates marks to every descendant of a branching B including parked grandchildren',()=>{
  const {original,ids,b}=chain();
  const split=addDiagramBranch(original,b,ids),arm=split.activeStepId,other=original.steps.at(-1)!.id;
  const nested=addDiagramBranch(split,arm,ids);
  let draft=beginDiagramInsertion(nested,b,ids);
  draft=updateDiagramCP(draft,draft.states[1].id,withMark(draft.states[1].doc));
  const result=finishDiagramInsertion(draft);
  for(const id of [b,arm,other,...(nested.branchSteps??[]).map(e=>e.step.id)]){
    const branch=selectDiagramBranchStep(result,id),step=branch.steps.find(s=>s.id===id)!;
    assert.ok(covered(branch.states.find(s=>s.id===step.afterId)!.doc,mark));
  }
  assert.equal(result.states[1],nested.states[1]);
});
