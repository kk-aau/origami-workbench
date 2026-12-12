import assert from 'node:assert/strict';
import test from 'node:test';
import ear from 'rabbit-ear';
import {blankDoc,line} from '../../src/app/state';
import {makeFlatFaceMatrices} from '../../src/core/flatFaceMatrices';
import {buildFold} from '../../src/core/geometry';
import type {Point} from '../../src/core/types';
import {materialSlitFixture} from '../fixtures/materialModel';

function folded(a:Point,b:Point){
  const doc=blankDoc('折轴',100,100);doc.segments.push(line(a,b,'V'));
  return buildFold(doc).graph;
}

test('exact horizontal, vertical and diagonal hinges reflect both coordinates exactly for either fixed face',()=>{
  const cases:[Point,Point,number[]][]=[
    [[0,50],[100,50],[1,0,0,-1,0,100]],[[50,0],[50,100],[-1,0,0,1,100,0]],
    [[0,0],[100,100],[0,1,1,0,0,0]],[[0,100],[100,0],[0,-1,-1,0,100,100]],
  ];
  for(const [a,b,reflection] of cases){
    const graph=folded(a,b),sparse=structuredClone(graph);
    delete sparse.faces_edges;delete sparse.edges_faces;delete sparse.faces_faces;
    for(const g of [graph,sparse])for(const root of [0,1]){
      const matrices=makeFlatFaceMatrices(g,root);
      assert.deepEqual(matrices[root],[1,0,0,1,0,0]);assert.deepEqual(matrices[1-root],reflection);
    }
  }
});

test('an almost-diagonal crease below the paper tolerance retains its original oblique reflection',()=>{
  const graph=folded([0,0],[100,100]);
  graph.vertices_coords.find(([x,y])=>x===100&&y===100)![1]+=1e-9;
  const matrices=makeFlatFaceMatrices(graph,0);
  assert.deepEqual(matrices,ear.graph.makeFacesMatrix2(graph,[0]));
  assert.ok(Math.abs(matrices[1][0])>1e-12);
});

test('holes and coordinate-equal material banks retain their original matrix path',()=>{
  const hole=folded([0,0],[100,100]),{graph:bank}=materialSlitFixture();
  const i=hole.vertices_coords.length;hole.vertices_coords.push([10,1],[11,1],[11,2]);
  const e=hole.edges_vertices.length;hole.edges_vertices.push([i,i+2],[i+2,i+1],[i+1,i]);
  hole.edges_faces!.push([0],[0],[0]);hole.edges_assignment.push('B','B','B');hole.edges_foldAngle.push(0,0,0);
  hole.faces_holes=hole.faces_vertices!.map((_,f)=>f===0?[[i,i+2,i+1]]:[]);
  hole.faces_holeEdges=hole.faces_vertices!.map((_,f)=>f===0?[[e,e+1,e+2]]:[]);
  const hinge=bank.edges_assignment.indexOf('F');bank.edges_assignment[hinge]='V';bank.edges_foldAngle[hinge]=180;
  for(const g of [hole,bank])assert.deepEqual(makeFlatFaceMatrices(g,0),ear.graph.makeFacesMatrix2(g,[0]));
});
