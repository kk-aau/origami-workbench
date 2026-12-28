import test from 'node:test';
import assert from 'node:assert/strict';
import {toolOffset} from '../../src/tutorial/playbackToolClearance';

const view={x:200,y:80,width:790,height:590};
const controls={x:650,y:610,width:311,height:32};

test('教学右下角落点和线段端点使工具上移，邻近投影保持同一行',()=>{
  assert.equal(toolOffset(controls,view,[[906,613]],[]),'0px -48px');
  assert.equal(toolOffset(controls,view,[[905,614],[704,580]],[]),'0px -96px');
  assert.equal(toolOffset(controls,view,[[906,613]],[{...controls,y:570}]),'0px -96px');
});

test('教学工具无冲突或没有放置空间时保持原位',()=>{
  assert.equal(toolOffset(controls,view,[],[]),'');
  assert.equal(toolOffset(controls,view,[[500,615]],[]),'');
  assert.equal(toolOffset(controls,controls,[[906,613]],[]),'');
});
