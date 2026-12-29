import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importDocument} from '../../src/core/formats';
import {readReliefGrid,reliefSample,type ReliefGrid} from '../../src/app/reliefGrid';
import {reliefFoldFile,reliefOBJ} from '../../src/app/reliefExport';
import {voxelFold} from '../../src/app/voxelFold';
import type {VoxelMethod} from '../../src/app/voxelPlan';
import {verifyVoxels} from '../../src/app/voxelVerification';

function fold(grid:ReliefGrid,method:VoxelMethod){
  const {doc,unit,plan,tops}=voxelFold(grid,method,237.25);
  const cp={name:doc.name,paper:doc.paper,segments:doc.segments};
  const result=verifyVoxels(cp,grid,unit,plan.margin);
  assert.deepEqual(result.heightMap,grid.cells);
  assert.ok(result.maxError<unit*1e-7);
  assert.ok(Math.abs(doc.paper.height/unit-plan.rows)<1e-8);
  assert.ok(Math.abs(doc.paper.width/unit-plan.cols)<1e-8);
  return {cp,unit,plan,tops,result};
}

// Sample inside a cell away from the half-grid seams. Test actual folded
// polygons independently of target height labels and CP roof annotations.
function horizontalAt({vertices,faces,unit}:ReturnType<typeof verifyVoxels>,x:number,y:number,z:number){
  const u=(x+0.37)*unit,v=(y+0.43)*unit;
  return faces.some(face=>{
    if(!face.every(i=>Math.abs(vertices[i][2]-z*unit)<1e-7*unit))return false;
    let inside=false;
    for(let j=0;j<face.length;j++){
      const [a,b]=vertices[face[j]],[c,d]=vertices[face[(j+1)%face.length]];
      if((b>v)!==(d>v)&&u<a+(c-a)*(v-b)/(d-b))inside=!inside;
    }
    return inside;
  });
}

test('第 4 页悬挑保留空底、悬臂下表面和顶面，FOLD 回读和 OBJ 均对应实折纸',()=>{
  const grid=reliefSample('overhang');
  const {cp,unit,plan,tops,result}=fold(grid,'naive');
  assert.deepEqual(tops.map(t=>[t.x,t.y,t.z]).sort(),[[1,1,1],[2,1,1]]);
  assert.equal(result.checkedFaces,21);
  const restored=importDocument(reliefFoldFile(cp,result.graph),'fold').doc;
  const again=verifyVoxels({...restored,metadata:undefined},grid,unit,plan.margin);
  for(const r of [result,again]){
    assert.equal(r.checkedFaces,21);
    for(const z of [0,1,2])assert.ok(horizontalAt(r,2,1,z));
    const lines=reliefOBJ(r).split('\n');
    const rows=(prefix:string)=>lines.filter(line=>line.startsWith(prefix)).map(line=>line.slice(2).split(' ').map(Number));
    assert.deepEqual(rows('v '),r.vertices);
    assert.deepEqual(rows('f '),r.faces.map(face=>face.map(i=>i+1)));
  }
  // Match folded vertices by unfolded paper location, including coincident layers.
  const key=(p:number[])=>p.map(n=>Math.round(n/unit*1e7)).join(',');
  const positions=new Map(result.graph.vertices_coords.map((p,i)=>[key(p),result.vertices[i]]));
  assert.equal(positions.size,again.vertices.length);
  again.graph.vertices_coords.forEach((p,i)=>{
    const original=positions.get(key(p));
    assert.ok(original);
    assert.ok(original.every((c,k)=>Math.abs(c-again.vertices[i][k])<unit*1e-7));
  });
});

test('倒 U 形从桥顶向下伸出右臂，右臂下方和桥下仍有空隙',()=>{
  const grid=readReliefGrid([[3,3,3]],[[0,3,1]]);
  const {result}=fold(grid,'side');
  assert.equal(result.checkedFaces,27);
  for(const [x,z] of [[1,0],[1,2],[2,0],[2,1],[2,3]])assert.ok(horizontalAt(result,x,0,z));
});

test('同排两块共享褶或侧壁后纸张缩小，三种策略均覆盖同一组 26 个外露面',()=>{
  const grid=reliefSample('pair');
  for(const [method,w,h,batches] of [['naive',9,8,2],['pleat',9,6,1],['side',7,6,1]] as const){
    const {plan,result}=fold(grid,method);
    assert.deepEqual([plan.cols,plan.rows,plan.steps.length],[w,h,batches]);
    assert.equal(result.checkedFaces,26);
    for(const x of [2,3])assert.ok(horizontalAt(result,x,2,1));
  }
});

test('小车共享侧壁后三批展开为 17×17 纸，完整覆盖 112 个外露面',()=>{
  const {plan,result}=fold(reliefSample('car'),'side');
  assert.deepEqual([plan.cols,plan.rows,plan.steps.length],[17,17,3]);
  assert.equal(result.checkedFaces,112);
});
