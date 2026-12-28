import {test} from 'node:test';
import assert from 'node:assert/strict';
import {activeFoldedModel,emptyFoldedModelCollection,foldedModelCollectionReducer as reduce,modelAnalysisTicket} from '../../src/app/foldedModelCollection';
import {blankDoc,line} from '../../src/app/state';
import {buildFold} from '../../src/core/geometry';
import {computeFlatFold,recomputeFlatLayers} from '../../src/core/flatFold';
import {flatPresentation} from '../../src/app/flatPresentation';
import type {FlatFoldResult} from '../../src/core/types';

function strips(){
  const doc=blankDoc('三折面',90,90);
  doc.segments.push(line([30,0],[30,90],'V'),line([60,0],[60,90],'V'));
  const source={doc,graph:buildFold(doc).graph};
  const first=computeFlatFold(doc);
  assert.equal(first.layers.status,'solved');
  const s=reduce(emptyFoldedModelCollection(),{type:'add',id:'a',name:'A',source,result:first});
  const models=reduce(s,{type:'snapshot-copy',id:'b',name:'B'});
  const before=activeFoldedModel(models)!.history.present!;
  const ticket=modelAnalysisTicket(models)!;
  const order=flatPresentation(before,'back').order;
  const face=order[0]===1?order[1]:order[0];
  const next=recomputeFlatLayers(before,{relativeConstraints:[{above:order.at(-1)!,below:face}]});
  assert.equal(next.layers.status,'solved');
  assert.equal(flatPresentation(next,'back').order.at(-1),face);
  return {models,before,next,ticket};
}

test('采用纸面关系只提交到目标平折模型，撤销重做独立于 CP 和其他结果',()=>{
  const {models,before,next,ticket}=strips();
  const source=structuredClone(models.entries[1].source);
  const result=reduce(models,{type:'apply-layers',ticket,result:next});
  assert.notEqual(result,models);
  assert.equal(result.entries[0],models.entries[0]);
  assert.deepEqual(result.entries[1].source,source);
  assert.deepEqual(result.entries[1].history.present!.geometry.vertices,before.geometry.vertices);
  assert.deepEqual(result.entries[1].history.present!.layers.relativeConstraints,next.layers.relativeConstraints);
  assert.equal(result.entries[1].history.past.length,1);
  const undone=reduce(result,{type:'edit',action:{type:'undo'}});
  assert.deepEqual(activeFoldedModel(undone)!.history.present,before);
  assert.deepEqual(activeFoldedModel(reduce(undone,{type:'edit',action:{type:'redo'}}))!.history.present,next);
});

test('未解决、几何已变或切换过目标的旧调整均不能采用',()=>{
  const {models,before,next,ticket}=strips();
  const apply=(s:typeof models,result:FlatFoldResult)=>reduce(s,{type:'apply-layers',ticket,result});
  const other=reduce(models,{type:'select',id:'a'});
  const back=reduce(other,{type:'select',id:'b'});
  assert.equal(apply(other,next),other);
  assert.equal(apply(back,next),back);
  assert.equal(apply(models,before),models);
  assert.equal(apply(models,{...next,layers:{status:'no-solution',message:'无解'}}),models);
  const moved=structuredClone(next);
  moved.geometry.vertices[0][0]+=1;
  assert.equal(apply(models,moved),models);
  const changed=apply(models,next);
  assert.equal(apply(changed,before),changed);
});
