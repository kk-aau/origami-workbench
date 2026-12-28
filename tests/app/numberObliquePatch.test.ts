import assert from 'node:assert/strict';
import {test} from 'node:test';
import {decodeNumberLayout,unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {digitMesh} from '../../src/app/numberOrigamiLayers';
import {obliquePatches,type ObliquePatch} from '../../src/app/numberObliquePatch';
import {numberStep,prepareNumberNet} from '../../src/app/numberObliqueNet';
import {numberOverlay} from '../../src/app/numberObliqueOverlay';

// Freeze the two pre-optimization geometries to measure the local change
// in isolation. The production catalogue already uses thinner starting grids.
const originalSeeds={
  '2027':'V781tK_NfXdkkajjQU39IQUQiAbmhAMVBCAVZiAAVhKAABCAAkAAAoAAAwDAAYJAAoIBA02kAgURJAaToCQnCag2E4AtlIIsFPNlsUJC',
  '0295':'Y5mt83K1h1ZoMRSZhKJKFgN0go5GoBd2BoBIZIoBI4poBg0lqBA2NGAgpiBAQUVDAAEKAAYdCAAOSCAgdEBAo4JNAgKwiCAciCZAAnRNKAaaGmyA0VApRBNrwUKDVAZD1oUtxsZKrKHnW',
};

function near(actual:number,expected:number){
  assert.ok(Math.abs(actual-expected)<1e-7,`${actual} ≠ ${expected}`);
}

// Recompute the complete arrangement from real creases. No stencil or
// original grid subdivision is used for the new depth distribution.
function audit(text:keyof typeof originalSeeds,patch:ObliquePatch){
  const {net,peak,peakArea,energy,energyDelta,creaseDelta,lengthDelta}=patch;
  const old=digitMesh(decodeNumberLayout(originalSeeds[text]))!;
  const prepared=prepareNumberNet(net,text);
  const {map,regions}=numberOverlay(prepared);
  assert.equal(prepared.count,3*patch.count);
  assert.equal(net.edges.length-prepared.folds.length,4*net.side);
  assert.equal(Math.max(...regions.map(r=>r.stack.length)),peak);
  let area=0,squared=0,material=0;
  for(const [i,region] of regions.entries()){
    const a=map.cells[i].area/(numberStep*numberStep),d=region.stack.length;
    if(d===peak)area+=a;
    squared+=d*d*a;
    material+=d*a;
  }
  near(area,peakArea);
  near(squared,energy);
  near(material,net.side**2);
  near(squared-old.regions.reduce((sum,r)=>sum+r.stack.length**2/4,0),energyDelta);
  let before=0,length=0;
  for(let i=0;i<old.adjacent.length;i++){
    const a=Math.floor(i/3),b=old.adjacent[i];
    if(b>a&&old.front[a]!==old.front[b]){
      before++;
      length+=i%3?Math.SQRT1_2:1;
    }
  }
  assert.equal(prepared.folds.length-before,creaseDelta);
  const total=prepared.folds.reduce((sum,{segment:{a,b}})=>sum+Math.hypot(a[0]-b[0],a[1]-b[1])/numberStep,0);
  near(total-length,lengthDelta);
}

test('2027 的斜三角替换缩小最厚区，组合候选的面积和折痕均与整纸重算一致',()=>{
  const original=decodeNumberLayout(originalSeeds['2027']),snapshot=structuredClone(original);
  const proposals=obliquePatches(original);
  assert.deepEqual(original,snapshot);
  const single=proposals.find(p=>p.count===1&&p.peakArea===1/12);
  assert.ok(single);
  assert.equal(single.peak,17);
  near(single.energyDelta,-34/3);
  assert.equal(single.creaseDelta,-2);
  audit('2027',single);
  const multiple=proposals.find(p=>p.count>1);
  assert.ok(multiple);
  assert.ok(multiple.energy<single.energy);
  audit('2027',multiple);
});

test('0295 的 24 等分可同时降低峰值、折线数量和总长度',()=>{
  const proposals=obliquePatches(decodeNumberLayout(originalSeeds['0295']));
  const patch=proposals.find(p=>p.count===1&&p.peak===19);
  assert.ok(patch);
  assert.equal(patch.creaseDelta,-6);
  assert.ok(patch.lengthDelta< -2.4);
  near(patch.energyDelta,-22);
  audit('0295',patch);
  assert.ok(digitMesh(unpackNumberLayout('0295',24))!.peak<patch.peak);
});

test('缺失格心或目标覆盖不完整时不给出局部替换',()=>{
  const lattice=decodeNumberLayout(originalSeeds['2027']);
  assert.deepEqual(obliquePatches({...lattice,centers:lattice.centers.slice(1)}),[]);
  const vertices=lattice.vertices.map(([x,y]):[number,number]=>[x+1,y]);
  const centers=lattice.centers.map(([x,y]):[number,number]=>[x+1,y]);
  assert.deepEqual(obliquePatches({...lattice,vertices,centers}),[]);
});
