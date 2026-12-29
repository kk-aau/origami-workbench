import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cubeExtrusion} from '../../src/app/cubeExtrusion';
import {readReliefGrid} from '../../src/app/reliefGrid';
import {verifyVoxels} from '../../src/app/voxelVerification';

const margin={left:1,right:1,top:1,bottom:1};
function sample(cells:number[][]){
  const grid=readReliefGrid(cells),doc=cubeExtrusion(grid,237.25);
  const {unit}=doc.metadata!.cubeExtrusion as {unit:number};
  return {grid,doc:{...doc,metadata:undefined},unit};
}

test('单格、共面接缝、回字形与空底板均逐面验算',()=>{
  for(const [cells,expected] of [
    [[[1]],5],
    [[[1,1]],8],
    [[[1,1,1],[1,0,1],[1,1,1]],25],
    [[[0,0,0],[0,0,0]],6],
    [[[1,0],[0,1]],12],
  ] as [number[][],number][]){
    const {doc,grid,unit}=sample(cells);
    const result=verifyVoxels(doc,grid,unit,margin);
    assert.equal(result.checkedFaces,expected);
    assert.deepEqual(result.heightMap,cells);
    assert.equal(result.vertices.length,result.graph.vertices_coords.length);
    assert.equal(result.graph.faces_vertices,result.faces);
    assert.ok(result.maxError<1e-7);
  }
});

test('错层、悬空和纸张边距都不能用目标模型补齐',()=>{
  const {doc,grid,unit}=sample([[1,1,1]]);
  assert.throws(()=>verifyVoxels(doc,readReliefGrid([[1,2,3]]),unit,margin),/覆盖|高度/);
  assert.throws(()=>verifyVoxels(doc,readReliefGrid([[1,2,1]],[[0,1,0]]),unit,margin),/覆盖|高度/);
  assert.throws(()=>verifyVoxels(doc,readReliefGrid([[1,0,1]]),unit,margin),/覆盖|高度/);
  assert.throws(()=>verifyVoxels(doc,grid,unit,{...margin,right:2}),/底板/);
  const hinge=doc.segments.find(s=>s.angle===-90)!;
  hinge.angle=-80;
  assert.throws(()=>verifyVoxels(doc,grid,unit,margin),/闭合/);
});
