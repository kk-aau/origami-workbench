import test from 'node:test';
import assert from 'node:assert/strict';
import {crossedThreshold,headerPosition} from '../../src/components/tutorialAuthor/graphGesture';

test('节点库按屏幕像素起拖，先扣除标题锚点再对齐网格',()=>{
  assert.equal(crossedThreshold({x:10,y:10},{x:13,y:13}),false);
  assert.equal(crossedThreshold({x:10,y:10},{x:13,y:14}),true);
  assert.deepEqual(headerPosition({x:93.25,y:24.5},false),{x:-7.75,y:4.5});
  assert.deepEqual(headerPosition({x:93.25,y:24.5},true),{x:-0,y:0});
  assert.deepEqual(headerPosition({x:89,y:47},true),{x:-16,y:32});
});
