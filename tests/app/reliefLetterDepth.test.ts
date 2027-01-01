import {test} from 'node:test';
import assert from 'node:assert/strict';
import {letterLayers} from '../../src/app/reliefLetterDepth';
import {scanPanels} from '../../src/app/reliefLetterSweep';

type V=[number,number,number];
function measure(...polygons:V[][]){
  const vertices:V[]=[];
  const faces=polygons.map(p=>p.map(v=>vertices.push(v)-1));
  return letterLayers(vertices,faces);
}
function flat(z:number):V[][]{
  return [[[0,0,z],[12,0,z],[12,6,z],[0,6,z]]];
}

test('凹面、共边和共点不增厚，顶底同投影分开统计，20 层达标',()=>{
  const a:V[]=[[0,0,0],[6,0,0],[12,0,0],[12,3,0],[6,3,0],[6,6,0],[0,6,0]];
  const b:V[]=[[6,3,0],[6,6,0],[12,6,0],[12,3,0]];
  const c:V[]=[[12,6,0],[14,6,0],[14,8,0]];
  const result=measure(...Array(20).fill(a),...Array(20).fill(b),c,...flat(6));
  assert.equal(result.peak,20);
  assert.equal(result.roofPeak,1);
  assert.equal(result.area21Plus,0);
  assert.equal(result.hotSpot?.[2],0);
});

test('竖壁和任意角斜面累加面内实际面积，正反向同面计层，峰值内点在斜面上',()=>{
  const wall:V[]=[[0,0,0],[0,0,6],[0,2,6],[0,2,0]];
  const tilt:V[]=[[0,0,0],[3,0,2],[3,2,2],[0,2,0]];
  const result=measure(...flat(0),...flat(6),...Array(21).fill(wall),
    ...Array(21).fill(tilt),[...tilt].reverse());
  assert.equal(result.peak,22);
  assert.equal(result.roofPeak,1);
  assert.ok(Math.abs(result.area21Plus-(12+2*Math.sqrt(13)))<1e-10);
  const [x,y,z]=result.hotSpot!;
  assert.ok(x>0&&x<3&&y>0&&y<2&&Math.abs(z-x*2/3)<1e-12);
});

test('窄斜带交叉位于端点之间，5×10⁻¹¹ 平方毫米的正面积仍计入峰值',()=>{
  const w=.00001;
  const ascending:V[]=[[0,0,50],[300,300,50],[300,300+w,50],[0,w,50]];
  const descending:V[]=[[0,200,50],[300,-100,50],[300,w-100,50],[0,200+w,50]];
  const result=measure(...Array(20).fill(ascending),descending);
  assert.equal(result.peak,21);
  assert.equal(result.roofPeak,21);
  assert.ok(Math.abs(result.area21Plus-w*w/2)<1e-17);
  const [x,y]=result.hotSpot!;
  assert.ok(y>x&&y<x+w&&y>200-x&&y<200-x+w);
});

test('分段斜边经浮点旋转后仍不重复计层，邻近的平行面单独计算',()=>{
  const rotate=([x,y,z]:V):V=>[x*Math.cos(.34)-y*Math.sin(.34),x*Math.sin(.34)+y*Math.cos(.34),z];
  const left:V[]=[[0,0,0],[0,80,0],[100,80,0]];
  const right:V[]=[[0,0,0],[100,0,0],[100,80,0],[70,56,0],[30,24,0]];
  const result=measure(left.map(rotate),right.map(rotate),...flat(.000001));
  assert.equal(result.peak,1);
  assert.equal(result.roofPeak,1);
});

test('最高点只有一条棱时没有顶面，缺少面片、无效坐标和非平面四边形明确报错',()=>{
  assert.equal(measure([[0,0,1],[1,0,1],[0,0,0]]).roofPeak,0);
  assert.throws(()=>letterLayers([],[]),/缺少/);
  assert.throws(()=>measure([[0,0,1],[1,0,1],[0,0,NaN]]),/坐标/);
  assert.throws(()=>measure([[0,0,0],[1,0,0],[1,1,0],[0,1,1]]),/不共面/);
  assert.throws(()=>measure([[0,0,0],[1,0,0],[2,0,0]]),/退化/);
});

test('闭环重建的微小共面偏差需要显式误差来源，不能吞掉独立平面或明显变形',()=>{
  const vertices:V[]=[
    [0,0,0],[200,0,0],[200,100,0],[0,100,0],
    [0,0,0],[200,0,0],[200,100,8e-9],[0,100,0],
    [0,0,2e-7],[200,0,2e-7],[200,100,2e-7],[0,100,2e-7],
  ];
  const faces=[[0,1,2,3],[7,6,5,4],[8,9,10,11]];
  assert.throws(()=>letterLayers(vertices,faces),/不共面/);
  assert.throws(()=>letterLayers(vertices,faces,{maxError:1e-9}),/不共面/);
  const stats=letterLayers(vertices,faces,{maxError:8e-9});
  assert.equal(stats.peak,2);
  assert.equal(stats.roofPeak,1);
  for(const maxError of [NaN,Infinity,-1e-9,1.01e-7]){
    assert.throws(()=>letterLayers(vertices,faces,{maxError}),/重建误差/);
  }
  vertices[6][2]=1e-5;
  assert.throws(()=>letterLayers(vertices,faces,{maxError:1e-7}),/不共面/);
});

test('长纸在相邻位置反复折回时，局部接缝不能截掉另一片厚区的整列面积',()=>{
  const vertices:V[]=[],faces:number[][]=[];
  function rect(x:number,y:number,w:number,h:number){
    const i=vertices.length;
    vertices.push([x,y,0],[x+w,y,0],[x+w,y+h,0],[x,y+h,0]);
    faces.push([i,i+1,i+2,i+3]);
  }
  for(let i=0;i<21;i++)rect(0,0,300,200);
  // Each pair has slightly different endpoint events from hinge transport.
  // The small patches are disjoint from the 21-layer stack, on the same plane.
  for(let i=1;i<=80;i++){
    rect(i,210,.25,1);
    rect(i+9e-8,210,.25,1);
  }
  const r=letterLayers(vertices,faces,{maxError:1e-7});
  assert.equal(r.peak,21);
  assert.equal(r.area21Plus,60000);
});

test('重复边合并时保留目标和纸面的独立绕数、真实窄缝及原始坐标',()=>{
  const w=1e-5;
  const left:[number,number][]=[[0,0],[100,0],[100,10],[0,10]];
  const right:[number,number][]=[[100+w,0],[200,0],[200,10],[100+w,10]];
  const goal:[number,number][]=[[0,0],[200,0],[200,10],[0,10]];
  const input=[left,[...left].reverse(),right];
  const original=structuredClone(input);
  let missing=0,stacked=0;
  scanPanels(input,[goal],1e-7,(area,p,q)=>{
    assert.equal(q,1);
    if(!p)missing+=area;
    if(p===2)stacked+=area;
  });
  assert.ok(Math.abs(missing-10*w)<1e-12);
  assert.equal(stacked,1000);
  assert.deepEqual(input,original);
});
