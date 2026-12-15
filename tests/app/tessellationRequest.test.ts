import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {test} from 'node:test';
import {readTessParams,tessPreset,unitRegularCenteredParams} from '../../src/app/tessellation';
import {unitRegularCenteredAltSidePairPreset} from '../../src/app/unitRegularCentered';
import {snapshotTessellation,waitForTessellationRetry} from '../../src/app/tessellationRequest';

test('镶嵌任务冻结输入，重建来源保存在工程参数中，发往计算端的几何只复制一次',()=>{
  const spec=unitRegularCenteredAltSidePairPreset();
  const input=unitRegularCenteredParams(spec);
  const {snapshot,request}=snapshotTessellation(input);
  assert.ok(snapshot.family==='custom'&&request.family==='custom');
  assert.notEqual(input,snapshot);
  assert.notEqual(input.vertices,snapshot.vertices);
  assert.notEqual(input.vertices[0],snapshot.vertices[0]);
  assert.notEqual(input.unitRegularCentered,snapshot.unitRegularCentered);
  assert.equal(request.vertices,snapshot.vertices);
  assert.equal(request.tileTwists,snapshot.tileTwists);
  assert.equal('unitRegularCentered' in request,false);
  assert.deepEqual(snapshot.unitRegularCentered,spec);
  input.vertices[0][0]+=1;
  input.faces[0].reverse();
  assert.ok(input.unitRegularCentered&&'centralTypes' in input.unitRegularCentered);
  input.unitRegularCentered.centralTypes[0]='V';
  assert.deepEqual(snapshot,unitRegularCenteredParams(spec));
  assert.deepEqual(readTessParams(JSON.parse(JSON.stringify(snapshot))),snapshot);
  assert.deepEqual(request.faces,snapshot.faces);
});

test('普通构造的计算输入沿用本次快照，后续修改不会影响已提交任务',()=>{
  const params=tessPreset('circular-twist');
  const {snapshot,request}=snapshotTessellation(params);
  assert.equal(request,snapshot);
  params.polygon[0][0]+=8;
  assert.deepEqual(snapshot,tessPreset('circular-twist'));
});

test('取消和正常等待结束均解除镶嵌重试监听，提前取消不会挂起',async()=>{
  const job=new AbortController();
  const retry=waitForTessellationRetry(job.signal);
  assert.equal(getEventListeners(job.signal,'abort').length,1);
  job.abort();
  assert.equal(getEventListeners(job.signal,'abort').length,0);
  await retry;
  await waitForTessellationRetry(job.signal);
  assert.equal(getEventListeners(job.signal,'abort').length,0);
  const next=new AbortController();
  await waitForTessellationRetry(next.signal);
  assert.equal(getEventListeners(next.signal,'abort').length,0);
});
