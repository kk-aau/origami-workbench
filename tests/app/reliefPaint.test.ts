import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyReliefGrid,readReliefGrid,RELIEF_HEIGHT} from '../../src/app/reliefGrid';
import {paintReliefCell,reliefStroke} from '../../src/app/reliefPaint';

test('one increment per cell on fast motion, reversal and reentry',()=>{
  const base=emptyReliefGrid(64,2);
  const stroke=reliefStroke(base,'add',9,{x:.5,y:.5});
  const first=stroke.grid;
  stroke.move({x:1000,y:.5});
  stroke.move({x:-1000,y:.5});
  stroke.move({x:-1000,y:1.5});
  stroke.move({x:63.5,y:1.5});
  assert.deepEqual(stroke.grid.cells.flat(),Array(128).fill(1));
  assert.equal(first.cells[0][1],0);
  assert.deepEqual(base,emptyReliefGrid(64,2));
});

test('diagonal crosses only the interiors, repeated remove is stable',()=>{
  const base=readReliefGrid([[2,2,2],[2,2,2],[2,2,2]]);
  const stroke=reliefStroke(base,'remove',0,{x:.5,y:2.5});
  stroke.move({x:2.5,y:.5});
  stroke.move({x:.5,y:2.5});
  assert.deepEqual(stroke.grid.cells,[[2,2,1],[2,1,2],[1,2,2]]);
});

test('height limits, set, erase and unchanged grid identity',()=>{
  const empty=emptyReliefGrid(1,1);
  assert.equal(paintReliefCell(empty,0,0,'remove',3),empty);
  const full=paintReliefCell(empty,0,0,'set',RELIEF_HEIGHT);
  assert.equal(full.cells[0][0],RELIEF_HEIGHT);
  assert.equal(paintReliefCell(full,0,0,'add',1),full);
  assert.deepEqual(paintReliefCell(full,0,0,'erase',5),empty);
});

test('layer deletion keeps the roof and adding the same layer fills only that gap',()=>{
  const base=readReliefGrid([[4,4,4]]);
  const stroke=reliefStroke(base,'remove',1,{x:.5,y:.5},2);
  stroke.move({x:2.5,y:.5});
  stroke.move({x:.5,y:.5});
  assert.deepEqual(stroke.grid,readReliefGrid([[4,4,4]],[[2,2,2]]));
  assert.equal(paintReliefCell(stroke.grid,1,0,'erase',1,2),stroke.grid);
  const restored=paintReliefCell(stroke.grid,1,0,'add',1,2);
  assert.deepEqual(restored,readReliefGrid([[4,4,4]],[[2,0,2]]));
  assert.deepEqual(paintReliefCell(restored,1,0,'erase',1,1),readReliefGrid([[4,4,4]],[[2,1,2]]));
});

test('column add and remove retain holes, set and erase rebuild the whole stack',()=>{
  const floating=paintReliefCell(emptyReliefGrid(1,1),0,0,'add',7,3);
  assert.deepEqual(floating,readReliefGrid([[3]],[[3]]));
  const taller=paintReliefCell(floating,0,0,'add',1);
  assert.deepEqual(taller,readReliefGrid([[4]],[[3]]));
  assert.deepEqual(paintReliefCell(taller,0,0,'remove',1),floating);
  assert.deepEqual(paintReliefCell(floating,0,0,'remove',1),emptyReliefGrid(1,1));
  assert.deepEqual(paintReliefCell(floating,0,0,'set',3),readReliefGrid([[3]]));
  assert.deepEqual(paintReliefCell(taller,0,0,'erase',3),emptyReliefGrid(1,1));
});

test('top layer can be painted and removed independently',()=>{
  const base=readReliefGrid([[1]]);
  const next=paintReliefCell(base,0,0,'add',1,32);
  assert.deepEqual(next,readReliefGrid([[32]],[[2**31-2]]));
  assert.equal(paintReliefCell(next,0,0,'add',1),next);
  assert.deepEqual(paintReliefCell(next,0,0,'remove',1,32),base);
});
