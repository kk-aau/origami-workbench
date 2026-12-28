import test from 'node:test';
import assert from 'node:assert/strict';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {gardenBasis} from '../../src/app/hydrangeaGardenBasis';
import {checkGarden} from '../../src/app/hydrangeaGardenCheck';
import {assembleGarden} from '../../src/app/hydrangeaGardenGeometry';
import {assembleJoin,joinChanges} from '../../src/app/hydrangeaJoinGeometry';
import {defaultJoinLayout} from '../../src/app/hydrangeaJoinTypes';
import {diagnose} from '../../src/core/diagnostics';
import {computeFlatFold} from '../../src/core/flatFold';
import {defaultAngle,type Doc,type FoldGraph,type Segment} from '../../src/core/types';

function verify(cp:Doc){
  assert.equal(new Set(cp.segments.map(s=>s.id)).size,cp.segments.length);
  assert.deepEqual(diagnose(cp).issues,[]);
  const {width,height}=cp.paper;
  let length=0;
  for(const {assignment,a,b} of cp.segments)if(assignment==='B'){
    assert.ok(a[0]===b[0]&&[0,width].includes(a[0])||a[1]===b[1]&&[0,height].includes(a[1]));
    length+=Math.hypot(b[0]-a[0],b[1]-a[1]);
  }
  assert.equal(length,2*(width+height));
}

test('方瓣与递归花阵默认从左上角纸面起算，花面朝前，花心从左向右、从上向下排列',()=>{
  for(const {rings,front,back} of [
    {rings:[[2,3],[4,5]],front:45,back:72},
    {rings:[[1,1,1],[1,1,1],[1,1,1]],front:76,back:25}
  ]){
    const {cp,centers}=assembleGarden(rings.map(row=>row.map(gardenBasis)),2,2);
    let source:FoldGraph|undefined;
    const {result,surface}=flatFoldPublication(computeFlatFold(cp,undefined,{},g=>{source=g;}));
    assert.equal(result.geometry.startingFace,0);
    assert.ok(source?.faces_vertices);
    const corner=source.vertices_coords.findIndex(([x,y])=>x===0&&y===0);
    assert.ok(corner>=0&&source.faces_vertices[0].includes(corner));
    assert.ok(surface?.status==='complete'&&surface.exact&&surface.opposite?.exact);
    assert.equal(surface.exact.faceIds.length,front);
    assert.equal(surface.opposite.exact.faceIds.length,back);
    const check=checkGarden(result,cp,centers,2,2,source);
    assert.ok(check.ok,check.message);
    check.actual.forEach((row,r)=>row.forEach(([x,y],c)=>{
      assert.ok(Math.hypot(x-(40+80*c),y-(40+80*r))<1e-8);
    }));
    const first=cp.segments[0],n=cp.segments.filter(s=>s.assignment==='B').length;
    assert.ok(cp.segments.slice(0,n).every(s=>s.assignment==='B'));
    assert.deepEqual(first.a,[0,0]);
    assert.ok(first.b[0]===0&&first.b[1]>0);
  }
});

test('单朵保留完整外圈、山谷和折角，阵列中的重复单元也不共享原件坐标',()=>{
  for(const n of [1,2,10]){
    const doc=gardenBasis(n);
    const fold=doc.segments.find(s=>s.assignment==='M'&&[s.a,s.b].every(([x])=>x>=40&&x<=120))!;
    fold.angle=-73;
    const original=structuredClone(doc);
    const {cp,centers,bridges}=assembleGarden([[doc]],2,1);
    assert.deepEqual(cp.paper,{width:160,height:160});
    assert.deepEqual(centers,[[[80,80]]]);
    assert.deepEqual(bridges,[]);
    assert.deepEqual(joinChanges(doc,cp),[]);
    assert.equal(cp.segments.length,doc.segments.length);
    const pair=assembleGarden([[doc,doc]],0,0);
    const [first,second]=pair.cp.segments.filter(s=>s.angle===-73);
    assert.deepEqual(first.a,fold.a);
    assert.deepEqual(second.a,[fold.a[0]+120,fold.a[1]]);
    first.a[0]=-1;
    cp.segments[0].a[0]=-1;
    assert.deepEqual(doc,original);
  }
});

test('二圈与深圈双拼，两格间距和既有八线收边同形，反向端点也能正确裁切',()=>{
  const a=gardenBasis(2),b=gardenBasis(3);
  for(const s of b.segments)[s.a,s.b]=[s.b,s.a];
  for(const vertical of [false,true]){
    const layout=defaultJoinLayout();
    if(vertical)layout.direction='below';
    const {cp,bridges}=assembleGarden(vertical?[[a],[b]]:[[a,b]],2,2);
    assert.deepEqual(joinChanges(assembleJoin(a,b,layout,'strip').cp,cp),[]);
    const point=(x:number,y:number)=>vertical?[y,x]:[x,y];
    assert.deepEqual(bridges.map(s=>[s.a,s.b,s.assignment,s.angle]),[40,50,60,70,90,100,110,120].map((p,i)=>{
      const ink='VVMMMMVV'[i]==='M'?'M':'V';
      return [point(140,p),point(180,p),ink,defaultAngle(ink)];
    }));
    verify(cp);
  }
});

test('异圈矩形横向密接、纵向空一格，真实纸心随横纵格距独立变化',()=>{
  const {cp,centers,bridges}=assembleGarden([[2,3,4],[5,8,10]].map(row=>row.map(gardenBasis)),0,1);
  assert.deepEqual(cp.paper,{width:400,height:300});
  assert.deepEqual(centers,[[[80,80],[200,80],[320,80]],[[80,220],[200,220],[320,220]]]);
  assert.equal(bridges.length,24);
  assert.ok(bridges.every(s=>s.a[0]===s.b[0]&&s.a[1]===140&&s.b[1]===160));
  verify(cp);
});

test('四口基本形 C 保留四条贯通线，密排时两单元直接相接',()=>{
  const c=gardenBasis(1);
  const {cp,bridges}=assembleGarden([[c,c],[c,c]],1,0);
  assert.deepEqual(cp.paper,{width:300,height:280});
  assert.deepEqual(bridges.map(s=>s.assignment).join(''),'VMMVVMMV');
  assert.deepEqual(bridges.map(s=>s.a[1]),[40,60,100,120,160,180,220,240]);
  verify(cp);
});

test('留白格与三圈花对角交错，零间距和有间距都不产生悬线或未分段交点',()=>{
  const flower=gardenBasis(3),space=gardenBasis(0);
  for(const gap of [0,1,2]){
    const {cp,bridges}=assembleGarden([[space,flower],[flower,space]],gap,gap);
    assert.equal(bridges.length,gap?32:0);
    verify(cp);
  }
  const {cp}=assembleGarden([[flower,space,flower]],2,0);
  const top=cp.segments.filter(s=>s.assignment==='B'&&s.a[1]===0&&s.b[1]===0);
  assert.equal(top.filter(s=>s.a[0]===250||s.b[0]===250).length,2);
  verify(cp);
});

test('拒绝空阵、缺格、间距越界、纸边异常、混接和截面山谷或方向错误',()=>{
  const a=gardenBasis(2),b=gardenBasis(3),c=gardenBasis(1);
  for(const bad of [[],[[]],[[a],[a,b]],[[a,undefined as unknown as Doc]]])assert.throws(()=>assembleGarden(bad,0,0));
  for(const gap of [-1,0.5,3,NaN])assert.throws(()=>assembleGarden([[a]],0,gap),/间距/);
  for(const cell of [a,gardenBasis(0)])assert.throws(()=>assembleGarden([[c,cell]],0,0),/不能混接/);
  const damaged=structuredClone(b);
  damaged.segments.splice(damaged.segments.findIndex(s=>s.assignment==='B'),1);
  assert.throws(()=>assembleGarden([[damaged]],1,1),/纸边/);
  const edit=(change:(s:Segment)=>void)=>{
    const copy=structuredClone(b);
    const s=copy.segments.find(s=>s.assignment==='M'&&[s.a,s.b].some(([x,y])=>x===20&&y===40))!;
    if(s.b[0]===20)[s.a,s.b]=[s.b,s.a];
    change(s);
    return ()=>assembleGarden([[a,copy]],0,0);
  };
  assert.throws(edit(s=>{s.assignment='V';s.angle=180;}),/第 2 列.*40.*山谷/);
  assert.throws(edit(s=>{s.b[1]++;}),/第 2 列.*40.*角度/);
});
