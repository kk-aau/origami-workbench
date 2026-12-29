import {test} from 'node:test';
import assert from 'node:assert/strict';
import {voxelFold} from '../../src/app/voxelFold';
import {verifyVoxels} from '../../src/app/voxelVerification';
import {cubeStage} from '../../src/app/cubeExtrusion';
import {emptyReliefGrid,hasVoxel,readReliefGrid,reliefSample,reliefStats,setVoxel,type ReliefGrid} from '../../src/app/reliefGrid';
import {voxelPlan,type VoxelMethod} from '../../src/app/voxelPlan';

const methods:VoxelMethod[]=['naive','pleat','side'];
type Vec=[number,number,number];
const add=(p:Vec,q:Vec,s=1):Vec=>[p[0]+s*q[0],p[1]+s*q[1],p[2]+s*q[2]];
const cross=([a,b,c]:Vec,[d,e,f]:Vec):Vec=>[b*f-c*e,c*d-a*f,a*e-b*d];
const negate=(p:Vec)=>add([0,0,0],p,-1);
interface Carrier {p:Vec;u:Vec;v:Vec}

// Independently replay all stages, tracking unused faces through every
// insertion, including earlier walls displaced by later naive steps.
function replay(grid:ReliefGrid,method:VoxelMethod){
  const plan=voxelPlan(grid,method),{left,right,top,bottom}=plan.margin;
  let cols=grid.width+left+right,rows=grid.height+top+bottom;
  let faces=new Map<number,Carrier>();
  for(let j=0;j<grid.height;j++)for(let i=0;i<grid.width;i++)
    faces.set((j+top)*cols+i+left,{p:[i,j,-1],u:[1,0,0],v:[0,1,0]});
  const seen=new Set<string>();
  for(const {width,height,rects,cubes} of plan.steps){
    assert.deepEqual([width,height],[cols,rows]);
    const stage=cubeStage(width,height,rects);
    const next=new Map<number,Carrier>();
    const moved=new Set(cubes.map(c=>c.j*cols+c.i));
    assert.equal(moved.size,cubes.length);
    assert.equal(cubes.length,rects.reduce((sum,r)=>sum+(r.right-r.left)*(r.bottom-r.top),0));
    for(const [id,f] of faces)if(!moved.has(id))next.set(stage.y[Math.floor(id/cols)]*stage.cols+stage.x[id%cols],f);
    for(const {i,j,x,y,z} of cubes){
      const rect=rects.find(r=>i>=r.left&&i<r.right&&j>=r.top&&j<r.bottom);
      assert.ok(rect);
      const {p,u,v}=faces.get(j*cols+i)!;
      const n=cross(u,v),q=add(p,n);
      assert.deepEqual(q,[x,y,z]);
      assert.ok(hasVoxel(grid,x,y,z)&&!seen.has(q.join()));
      seen.add(q.join());
      const center=stage.y[j]*stage.cols+stage.x[i];
      next.set(center,{p:q,u,v});
      if(i===rect.left)next.set(center-1,{p:q,u:n,v});
      if(i===rect.right-1)next.set(center+1,{p:q,u:negate(n),v});
      if(j===rect.top)next.set(center-stage.cols,{p:q,u,v:n});
      if(j===rect.bottom-1)next.set(center+stage.cols,{p:q,u,v:negate(n)});
    }
    faces=next;cols=stage.cols;rows=stage.rows;
  }
  assert.deepEqual([cols,rows],[plan.cols,plan.rows]);
  assert.equal(seen.size,reliefStats(grid).count);
  return plan;
}

test('two adjacent cubes use the three distinct sheet layouts',()=>{
  const grid=reliefSample('pair');
  assert.deepEqual(methods.map(m=>{const p=replay(grid,m);return [p.cols,p.rows]}),[[9,8],[9,6],[7,6]]);
});

test('rotated overhangs, branching and downward extrusion preserve wall frames',()=>{
  for(const method of methods){
    const p=replay(reliefSample('overhang'),method);
    assert.deepEqual([p.cols,p.rows],[9,9]);
    for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
      let grid=emptyReliefGrid(5,5);
      for(const [a,b,z] of [[0,0,0],[0,0,1],[0,0,2],[1,0,2],[1,1,2],[1,1,1],[1,1,3],[1,-1,2],[2,1,1]])
        grid=setVoxel(grid,2+a*dx-b*dy,2+a*dy+b*dx,z,true);
      replay(grid,method);
    }
  }
});

test('multiple roots, edge margins, three-level car and disconnected components',()=>{
  for(const method of methods){
    const p=replay(readReliefGrid([[1,0,0],[0,0,0],[0,2,0]]),method);
    assert.deepEqual(p.margin,{left:1,right:0,top:1,bottom:1});
    const car=replay(reliefSample('car'),method);
    if(method!=='naive')assert.equal(car.steps.length,3);
    assert.throws(()=>voxelPlan(setVoxel(readReliefGrid([[1,0,0]]),2,0,1,true),method),/悬空/);
  }
});

test('large plans need no materialized sheet',()=>{
  const grid=readReliefGrid(Array.from({length:32},()=>Array(32).fill(8)));
  for(const method of methods){
    const p=voxelPlan(grid,method);
    assert.equal(p.cols,34+(method==='naive'?16384:method==='side'?16:512));
    assert.equal(p.cols,p.rows);
  }
});

test('deferred rectangles share pleats across heights and reconstruct every exterior face',()=>{
  const car=reliefSample('car');
  const rotated=readReliefGrid(Array.from({length:car.width},(_,x)=>car.cells.map(row=>row[x]).reverse()));
  for(const grid of [car,rotated]){
    const {doc,unit,plan}=voxelFold(grid,'side');
    assert.deepEqual([plan.cols,plan.rows],[17,17]);
    assert.deepEqual(plan.steps.map(s=>s.cubes.length),[18,18,13]);
    assert.deepEqual(plan.steps.map(s=>s.rects.length),[1,1,5]);
    const wings=plan.steps[2].cubes.filter(c=>c.z===0);
    assert.equal(wings.length,4);
    assert.ok(wings.every(c=>Math.abs(c.n)===(grid===car?2:1)));
    if(grid===car)assert.deepEqual(wings.map(c=>[c.i,c.j]),[[4,2],[7,2],[4,8],[7,8]]);
    const result=verifyVoxels(doc,grid,unit,plan.margin);
    assert.ok(result.maxError<1e-8);
    assert.deepEqual(result.heightMap,grid.cells);
    assert.equal(result.checkedFaces,112);
  }
  for(const m of methods)assert.deepEqual(voxelPlan(emptyReliefGrid(),m).steps,[]);
});
test('an overhang keeps its lower face and a wider wall layout loses to the original base',()=>{
  const overhang=reliefSample('overhang');
  const {doc,unit,plan}=voxelFold(overhang,'side');
  // Eight ground tiles plus thirteen exposed cube faces, including the underside.
  assert.equal(verifyVoxels(doc,overhang,unit,plan.margin).checkedFaces,21);
  const grid=readReliefGrid([[2,0,2,1],[1,2,3,0],[2,0,3,3]]);
  const base=voxelFold(grid,'side');
  assert.deepEqual([base.plan.cols,base.plan.rows],[26,19]); // wall attachment would use 28 x 19
  assert.ok(base.plan.steps.every(step=>step.cubes.every(c=>c.n===3)));
  assert.deepEqual(verifyVoxels(base.doc,grid,base.unit,base.plan.margin).heightMap,grid.cells);
});
