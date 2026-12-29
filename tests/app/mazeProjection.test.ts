import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mazeProjection} from '../../src/app/mazeProjection';

const view={yaw:-18,pitch:57,front:false};
const line={width:1,height:0,rows:['-']};

test('front view preserves baseline and offsets tops by half a wall height on both axes',()=>{
  const front={...view,front:true};
  const svg=mazeProjection(line,1,front);
  assert.equal(svg,mazeProjection(line,1,{...front,yaw:125,pitch:10}));
  assert.ok(svg.includes('M0.4,-0.6L1.6,-0.6'));
  assert.ok(mazeProjection(line,2,front).includes('M0.15,-0.35L1.35,-0.35'));
});

test('opposite low views reverse occlusion of parallel walls',()=>{
  const grid={width:1,height:1,rows:['-','xx','-']};
  for(const yaw of [0,180]){
    const svg=mazeProjection(grid,1,{yaw,pitch:10,front:false});
    const bases=[...svg.matchAll(/M[-.\d]+,([-.\d]+)L/g)].slice(1,-2).map(m=>Number(m[1]));
    assert.equal(bases.length,6);
    assert.ok(bases[0]<bases[5]);
    assert.equal(bases[0]<0,yaw===180);
  }
});

test('blank and degenerate grids retain a finite floor and never inject input markup',()=>{
  const blank={width:6,height:5,rows:Array.from({length:11},(_,i)=>'x'.repeat(6+i%2))};
  assert.equal(mazeProjection(blank,1,view).match(/<polyline /g)?.length,13);
  for(const grid of [{width:0,height:0,rows:['<script>']},{width:0,height:1,rows:['','|','']},line]){
    const svg=mazeProjection(grid,1,{...view,pitch:90});
    assert.doesNotMatch(svg,/script|NaN|Infinity/);
    assert.equal(svg.match(/<path /g)?.length,grid.width+grid.height+1);
    assert.ok(svg.match(/viewBox="([^"]+)"/)?.[1].split(' ').slice(2).every(n=>Number(n)>0));
  }
});

test('full 4096-node lattice retains all edges while batching faces',()=>{
  const rows=Array.from({length:127},(_,i)=>i%2 ? '|'.repeat(64) : '-'.repeat(63));
  const svg=mazeProjection({width:63,height:63,rows},1,view);
  assert.equal(svg.split('<path').at(-1)?.match(/M/g)?.length,8064);
  assert.ok((svg.match(/<path /g)?.length ?? 0)<510);
});
