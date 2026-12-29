import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reliefSample,setVoxel,emptyReliefGrid,reliefStats,hasVoxel} from '../../src/app/reliefGrid';
import {readReliefDesign,newRelief,reliefView,reliefDesignFile} from '../../src/app/reliefDesign';
import {generateRelief,reliefPlan} from '../../src/app/reliefFold';
import {voxelSequence} from '../../src/app/voxelSequence';
import {voxelPlan} from '../../src/app/voxelPlan';

test('分批折叠从同张纸展开，按凸出反序逐批接入真实折角',()=>{
  for(const tag of ['overhang','car','pair'] as const){
    for(const strategy of (tag==='pair'?['naive','pleat','side']:['side']) as ('naive'|'pleat'|'side')[]){
      const input={...newRelief(),grid:reliefSample(tag),strategy};
      const fold=generateRelief(input),n=fold.batches.length;
      const peak:number[]=[];
      assert.equal(n,reliefPlan(input).batches);
      for(let completed=0;completed<=n;completed++){
        const state=voxelSequence(input,completed);
        assert.equal(state.unit,fold.verified.unit);
        const max=Math.max(...state.vertices.map(v=>v[2]))/state.unit;
        const w=Math.max(...state.graph.vertices_coords.map(v=>v[0])),h=Math.max(...state.graph.vertices_coords.map(v=>v[1]));
        assert.ok(Math.abs(w-fold.doc.paper.width)<1e-7&&Math.abs(h-fold.doc.paper.height)<1e-7);
        assert.ok(Math.abs(max-Math.round(max))<1e-7);
        peak.push(Math.round(max));
      }
      assert.equal(peak[0],0);
      assert.equal(peak.at(-1),reliefStats(input.grid).max);
      if(tag==='car')assert.deepEqual(peak,[0,1,2,3]);
      if(tag==='overhang')assert.deepEqual(peak,[0,1,1,2]);
      assert.throws(()=>voxelSequence(input,n+1));
    }
  }
});

test('版本 2 保留最高层、缺层和策略，旧版仍可读取，不接收篡改的缺层位',()=>{
  const original=newRelief();
  assert.equal(JSON.parse(reliefDesignFile(original,reliefView())).version,1);
  const grid=setVoxel(reliefSample('overhang'),0,0,31,true);
  assert.equal(reliefStats(grid).count,4);
  assert.ok(hasVoxel(grid,0,0,31));
  assert.ok(!hasVoxel(grid,0,0,30));
  const design={...original,grid,strategy:'side' as const};
  const text=reliefDesignFile(design,reliefView());
  assert.equal(JSON.parse(text).version,2);
  const loaded=readReliefDesign(text);
  assert.deepEqual(loaded.design,design);
  assert.equal(reliefDesignFile(loaded.design,loaded.view),text);
  assert.equal(reliefDesignFile({strategy:'side',...original,grid},{pitch:35,yaw:36}),text);
  // A free component cannot be produced by the unassisted side algorithm.
  // The editor now inserts a real folded support instead of filling the gap.
  assert.throws(()=>voxelPlan(design.grid,'side'),/悬空/);
  const supported=generateRelief(design);
  assert.equal(supported.method,'supported');
  assert.equal(supported.supports.length,1);
  assert.ok('checkedSupport' in supported.verified&&Number(supported.verified.checkedSupport)>0);
  assert.deepEqual(supported.verified.heightMap,grid.cells);
  assert.equal(supported.batches[0],0);
  assert.equal(supported.batches.reduce((a,b)=>a+b,0),4);
  assert.throws(()=>readReliefDesign(JSON.stringify({...JSON.parse(text),version:1})));
  const bad=JSON.parse(text);bad.gaps[0][0]=2**31;
  assert.throws(()=>readReliefDesign(JSON.stringify(bad)));
  const sample=reliefSample('overhang');
  assert.throws(()=>generateRelief({...original,grid:sample,forceTerrain:true}),/正交地形/);
  const result=generateRelief({...original,grid:sample});
  assert.equal(result.method,'side');
  assert.ok('checkedFaces' in result.verified&&result.verified.checkedFaces===21);
  assert.ok(!hasVoxel(sample,2,1,0)&&hasVoxel(sample,2,1,1));
  const noGaps=setVoxel(sample,2,1,0,true);
  assert.ok(!noGaps.gaps);
  assert.deepEqual(setVoxel(noGaps,2,1,0,false),sample);
  assert.deepEqual(setVoxel(setVoxel(emptyReliefGrid(1,1),0,0,31,true),0,0,31,false),emptyReliefGrid(1,1));
});
