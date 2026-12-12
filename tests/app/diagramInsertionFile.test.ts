import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {adoptDiagramPose,createDiagramProject,updateDiagramCP,updateDiagramFoldLink,updateDiagramStep} from '../../src/app/diagramProject';
import {beginDiagramInsertion,cancelDiagramInsertion,finishDiagramInsertion} from '../../src/app/diagramInsertion';
import {createDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {readIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {prepareDiagramFileContent} from '../../src/app/diagramPreparedFile';
import {restoreSavedDiagramSnapshot} from '../../src/app/diagramSavedSnapshot';
import {normalizeDiagramCP} from '../../src/app/diagramCP';
import {computeFlatFold} from '../../src/core/flatFold';
import type {DiagramProjectImportReply,DiagramProjectImportRequest} from '../../src/app/diagramProjectImportTask';

test('full file preparation preserves the same raw insertion boundary on both sides of the join',()=>{
  const doc=blankDoc('插入边界',100,100);
  doc.segments.push({id:'mark',a:[50,0],b:[50,100],assignment:'F',angle:0});
  doc.segments.push({...doc.segments.at(-1)!,id:'copied-mark'});
  const base=createDiagramProject(doc),draft=beginDiagramInsertion(base,base.activeStepId);
  assert.equal(normalizeDiagramCP(doc).changed,true);
  const posed=adoptDiagramPose(draft,draft.activeStepId,draft.states[0].id,computeFlatFold(doc));
  const linked=updateDiagramFoldLink(posed,posed.activeStepId,{enabled:true,layers:'all',selectedFaces:[]});
  const saved=updateDiagramStep(linked,linked.activeStepId,{description:'保留编辑过的承接页'});
  const {ready}=prepareDiagramFileContent(saved);
  assert.deepEqual(ready.states,saved.states);
  assert.deepEqual(ready.insertion,saved.insertion);
  assert.deepEqual(ready.steps[0].annotations,saved.steps[0].annotations);
  assert.equal(finishDiagramInsertion(ready).activeStepId,base.activeStepId);
});

test('a transferred unfinished insertion retains its unsolved layers, raw starting CP and reproducible join error',async()=>{
  const doc=blankDoc('待诊断的插入',100,100);
  doc.segments.push({id:'hinge',a:[25,0],b:[25,100],assignment:'V',angle:90});
  assert.equal(normalizeDiagramCP(doc).changed,true,'T joins on the uncut paper edges require normalization');
  const base=createDiagramProject(doc),spatial=createDiagramSpatialPose(doc);
  const original=adoptDiagramPose(base,base.activeStepId,base.states[0].id,spatial.result,undefined,spatial.spatial);
  const draft=beginDiagramInsertion(original,original.activeStepId);
  const changed=updateDiagramCP(draft,draft.states[1].id,{...doc,segments:[...doc.segments,
    {id:'added',a:[70,0],b:[70,100],assignment:'M',angle:-180}]});
  const saved=structuredClone(updateDiagramStep(changed,changed.activeStepId,{description:'检查这一条山折'}));
  const held=saved.insertion!.original.steps[0];
  held.pose!.result.layers={status:'unknown',message:'本步纸层尚未确定'};
  if(held.paperStates)held.paperStates.spatial=held.pose;
  const corrupt=structuredClone(saved),corruptPose=corrupt.insertion!.original.steps[0].pose!;
  corruptPose.result.layers.faceOrders=[];
  assert.equal(restoreSavedDiagramSnapshot(corrupt),undefined,'unsolved layers cannot claim an ordering');
  corruptPose.spatial!.vertices[0][0]+=5;
  assert.throws(()=>restoreSavedDiagramSnapshot(corrupt));
  const expectedError=()=>{try{finishDiagramInsertion(saved);}catch(err){return (err as Error).message;}};
  const reason=expectedError();assert.match(reason??'',/折痕类型或位置/);

  const scope=globalThis as any,oldSelf=scope.self,oldPost=scope.postMessage,oldMessage=scope.onmessage;
  scope.self=scope;
  try{
    await import('../../src/workers/diagramProjectImport.worker');
    const handle=scope.onmessage as (event:{data:DiagramProjectImportRequest})=>Promise<void>;
    const replies:(DiagramProjectImportReply|{type:'diagram-file';blob:Blob;restored:boolean})[]=[];
    scope.postMessage=(reply:typeof replies[number])=>{
      replies.push(reply);
      if(reply.type==='diagram-begin'||reply.type==='diagram-chunk')queueMicrotask(()=>void handle({data:{type:'continue-diagram'}}));
    };
    await handle({data:{type:'export-diagram-file',project:saved,indexed:true,snapshot:true}});
    const file=replies.at(-1);assert.ok(file?.type==='diagram-file');assert.equal(file.restored,false);
    await handle({data:new File([file.blob],doc.name+'.zds')});
    const opened=replies.at(-1);assert.ok(opened?.type==='diagram-indexed',JSON.stringify(opened));
    assert.equal(opened.restored,false);assert.equal(opened.portable,false);
    const {project}=await readIndexedDiagram(opened.file);
    assert.deepEqual(JSON.parse(JSON.stringify(project)),JSON.parse(JSON.stringify(saved)));
    assert.throws(()=>finishDiagramInsertion(project),{message:reason});
    assert.deepEqual(cancelDiagramInsertion(project),JSON.parse(JSON.stringify(saved.insertion!.original)));
    const repaired=updateDiagramCP(project,project.states[1].id,doc);
    assert.equal(finishDiagramInsertion(repaired).activeStepId,original.activeStepId);
  }finally{scope.self=oldSelf;scope.postMessage=oldPost;scope.onmessage=oldMessage;}
});
