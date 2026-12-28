import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleCorners,isCornerBasis} from '../../src/app/hydrangeaCornerGeometry';
import {diagnose} from '../../src/core/diagnostics';
import {defaultAngle,type Doc,type Point} from '../../src/core/types';

// Synthetic single cross. Its upper or right ray is a valley, while the two
// rays entering neighbouring squares are mountains in both variants.
function cross(right=false,n=24):Doc {
  const segments:Doc['segments']=[];
  function line(a:Point,b:Point,assignment:'B'|'M'|'V'){
    segments.push({id:'s'+segments.length,a,b,assignment,angle:defaultAngle(assignment)});
  }
  line([52,0],[0,0],'B');
  line([0,0],[0,52],'B');
  line([0,52],[52,52],'B');
  line([52,0],[52,52],'B');
  const u=52-n;
  if(right){
    line([u,n],[52,n],'V');
    line([0,n],[u,n],'M');
    line([u,52],[u,0],'M');
  }else{
    line([u,0],[u,n],'V');
    line([u,n],[u,52],'M');
    line([52,n],[0,n],'M');
  }
  return {name:'十字',paper:{width:700,height:500},segments};
}

test('按真正的方形纸边归一，接受等比缩放、平移、端点反向和折线重分段',()=>{
  const unit=cross(),copy=structuredClone(unit);
  copy.name='其他';
  const last=copy.segments.pop()!;
  copy.segments.push({...last,b:[9,24]},{...last,id:'extra',a:[0,24],b:[9,24]});
  for(const s of copy.segments.reverse())for(const p of [s.a,s.b]){
    p[0]=137.5+p[0]*3.125;
    p[1]=12+p[1]*3.125;
  }
  copy.segments.find(s=>s.a[0]===300)!.a[0]+=1e-13;
  assert.ok(isCornerBasis(copy));
  const saved=structuredClone(copy);
  const {cp,centers,shared}=assembleCorners([[copy,unit],[unit,copy]]);
  assert.deepEqual(cp,assembleCorners([[unit,unit],[unit,unit]]).cp);
  assert.deepEqual(cp.paper,{width:300,height:300});
  assert.deepEqual(centers,[[[81.25,81.25],[218.75,81.25]],[[81.25,218.75],[218.75,218.75]]]);
  assert.equal(cp.segments.length,24);
  assert.equal(new Set(cp.segments.map(s=>s.id)).size,24);
  assert.deepEqual(cp.segments.slice(0,12).map(s=>s.assignment),Array(12).fill('B'));
  assert.deepEqual([cp.segments[0].a,cp.segments[0].b],[[0,0],[0,75]]);
  assert.deepEqual(diagnose(cp).issues,[]);
  assert.deepEqual(shared.map(s=>[s.a,s.b]),[
    [[75,137.5],[75,162.5]],[[137.5,75],[162.5,75]],[[137.5,225],[162.5,225]],[[225,137.5],[225,162.5]]
  ]);
  assert.ok(shared.every(s=>s.assignment==='M'&&s.angle===-180));
  cp.segments[0].a[0]=90;
  assert.deepEqual(copy,saved);
});

test('原向为右上角，按屏幕行列独立旋转四块，保留各自的外侧谷线',()=>{
  const a=cross(),b=cross(true);
  const {cp}=assembleCorners([[a,b],[b,a]]);
  assert.deepEqual(cp.segments.filter(s=>s.assignment==='V').map(s=>[s.a,s.b]),[
    [[0,75],[75,75]],[[0,225],[75,225]],[[225,75],[300,75]],[[225,225],[300,225]]
  ]);
  assert.deepEqual(diagnose(cp).issues,[]);
});

test('拒绝错误行列、缺失纸边、越界、非网格斜线、重复或折角不符的线段',()=>{
  const a=cross();
  for(const cells of [[],[[a,a]],[[a,a],[a]],[[a,a],[a,null as unknown as Doc]]])
    assert.throws(()=>assembleCorners(cells),/单元/);
  for(const change of [
    (d:Doc)=>d.segments.shift(),
    (d:Doc)=>d.segments[0].a[0]++,
    (d:Doc)=>d.segments[5].a[0]+=1e-7,
    (d:Doc)=>d.segments[4].a[1]=-1,
    (d:Doc)=>d.segments[5].b[0]++,
    (d:Doc)=>d.segments.push({...d.segments[4],id:'extra'}),
    (d:Doc)=>d.segments[6].angle=-90
  ]){
    const d=cross();
    change(d);
    assert.equal(isCornerBasis(d),false);
    assert.throws(()=>assembleCorners([[a,d],[a,a]]));
  }
});

test('搭接处缺线、山谷相反或各自可接但接缝不同都不能强行拼合',()=>{
  const a=cross(),other=cross(false,22);
  assert.ok(isCornerBasis(other));
  assert.throws(()=>assembleCorners([[a,a],[other,a]]),/第 2 行第 1 列.*搭接/);
  const missing=cross();
  missing.segments[6].b[0]=1;
  const reversed=cross();
  reversed.segments[6].assignment='V';
  reversed.segments[6].angle=180;
  for(const bad of [missing,reversed]){
    assert.equal(isCornerBasis(bad),false);
    assert.throws(()=>assembleCorners([[a,a],[a,bad]]),/搭接/);
  }
});
