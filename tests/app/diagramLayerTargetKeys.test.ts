import {test} from 'node:test';
import assert from 'node:assert/strict';
import {layerTargetKeys} from '../../src/components/diagramLayerTargetKeys';
import type {FoldGraph} from '../../src/core/types';

const graph:FoldGraph={
  vertices_coords:[[0,0],[1,0],[0,1],[1,1]],
  edges_vertices:[],edges_assignment:[],edges_foldAngle:[],
  faces_vertices:[[0,1,2],[1,3,2]],
};
test('纸层控件按材料区域识别，旋转起点、反向及重排不改变身份',()=>{
  const keys=layerTargetKeys(graph,1e-6,'cp');
  assert.ok(keys.every(Boolean));
  assert.notEqual(keys[0],keys[1]);
  assert.deepEqual(layerTargetKeys({...graph,faces_vertices:[[3,1,2],[1,2,0]]},1e-6,'cp'),[keys[1],keys[0]]);
  assert.notDeepEqual(layerTargetKeys(graph,1e-6,'cp','window'),keys);
  assert.notDeepEqual(layerTargetKeys(graph,1e-6,'after'),keys);
});
test('重合、无效、过长的纸层目标不注册',()=>{
  assert.deepEqual(layerTargetKeys({...graph,faces_vertices:[[0,1,2],[2,1,0],[]]},1e-6,'cp'),[undefined,undefined,undefined]);
  assert.deepEqual(layerTargetKeys(graph,1e-6,'x'.repeat(256)),[undefined,undefined]);
});
