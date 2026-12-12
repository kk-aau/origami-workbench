import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {blankDoc} from '../../src/app/state';
import {buildDiagramFold} from '../../src/core/geometry';
import type {FoldGraph} from '../../src/core/types';
import {connectedSinkCrease,containsSinkCrease,nearestSinkCrease,selectableSinkCrease,toggleSinkCrease,type SinkCrease} from '../../src/app/diagramSinkSelection';

test('点击闭合线支持多选和反选，重分段后的反选保留所选线的两端',()=>{
  const seam:SinkCrease={a:[0,0],b:[0,20]},other:SinkCrease={a:[0,0],b:[10,10]};
  const picked=toggleSinkCrease(toggleSinkCrease([],seam,1e-6),other,1e-6);
  assert.deepEqual(picked,[seam,other]);
  assert.deepEqual(toggleSinkCrease(picked,{a:other.b,b:other.a},1e-6),[seam]);
  const middle:SinkCrease={a:[0,13],b:[0,5]};
  assert.ok(containsSinkCrease(seam,middle,1e-6));
  assert.deepEqual(toggleSinkCrease(picked,middle,1e-6),[{a:[0,0],b:[0,5]},{a:[0,13],b:[0,20]},other]);
});

test('闭合线来自 CP 材料坐标，允许纸边和峰谷折痕',()=>{
  const doc=blankDoc('选线',100,100);
  doc.segments.push({id:'fold',a:[0,0],b:[100,100],assignment:'V',angle:180});
  const graph=buildDiagramFold(doc).graph;
  for(const [index,[a,b]] of graph.edges_vertices.entries()){
    assert.deepEqual(selectableSinkCrease(graph,index),{a:graph.vertices_coords[a],b:graph.vertices_coords[b]});
  }
  assert.equal(selectableSinkCrease(graph,-1),undefined);
});

test('密图取最近的线，Shift 仅通过相连且同型同角度的直线段',()=>{
  const graph:FoldGraph={
    vertices_coords:[[0,0],[3,0],[6,0],[9,0],[12,0],[3,9],[13,0],[14,0]],
    edges_vertices:[[0,1],[1,2],[2,3],[3,4],[1,5],[6,7]],
    edges_assignment:['M','M','M','M','V','M'],
    edges_foldAngle:[-180,-180,-180,-90,180,-180],
  };
  assert.equal(nearestSinkCrease(graph,[2.8,.1],2),0);
  assert.equal(nearestSinkCrease(graph,[0,6],1),undefined);
  assert.deepEqual(connectedSinkCrease(graph,1,1e-6),{a:[0,0],b:[9,0]});
  graph.edges_assignment[2]='F';
  assert.deepEqual(connectedSinkCrease(graph,1,1e-6),{a:[0,0],b:[6,0]});
  graph.edges_vertices[3]=[1,4];graph.edges_foldAngle[3]=-180;
  assert.deepEqual(connectedSinkCrease(graph,0,1e-6),{a:[0,0],b:[3,0]});
  assert.deepEqual(connectedSinkCrease(graph,5,1e-6),{a:[13,0],b:[14,0]});
});
