import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasNumberLayout,hasObliqueParts,numberDivisionChoices,numberDivisionFactors,numberGridGuide} from '../../src/app/numberOrigamiDivisions';
import {obliqueParts} from '../../src/app/numberObliqueParts';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {generateNumberOrigami} from '../../src/app/numberOrigami';

test('全部四位数字都有可用的推荐网格，候选只含允许的倍数',()=>{
  assert.deepEqual(numberDivisionFactors,[2,3,5,7,9,11,13]);
  for(let i=0;i<10000;i++){
    const text=String(i).padStart(4,'0');
    const {min,max,options,recommended,verified,depths}=numberDivisionChoices(text);
    assert.ok(verified.includes(recommended),text);
    assert.ok(verified.every(n=>Number.isInteger(depths[n])&&depths[n]>0&&depths[n]<=20),text);
    assert.ok(depths[recommended]<=Math.min(...Object.values(depths))+2,text);
    assert.equal(options[0],min);
    assert.equal(max,32);
    assert.ok(verified.every(n=>options.includes(n)),text);
    assert.ok(options.every(n=>Number.isInteger(n)&&n>=min&&n<=max&&numberDivisionFactors.some(d=>n%d===0)),text);
    if(hasNumberLayout(text,recommended))assert.equal(unpackNumberLayout(text,recommended).side,recommended);
    else{
      assert.ok(hasObliqueParts(text,recommended));
      assert.equal(obliqueParts(text,recommended)[0].side,recommended);
    }
  }
});

test('2026 可以用不同的真实等分生成，不能只给相同的 CP 重新编号',()=>{
  const sizes=[22,24,25,26,27,28,30,32];
  assert.equal(numberDivisionChoices('２０２６').recommended,24);
  for(const n of sizes){
    const m=generateNumberOrigami('2026',undefined,undefined,n);
    assert.equal(m.divisions,n);
    const border=m.doc.segments.filter(s=>s.assignment==='B');
    const length=border.reduce((sum,{a,b})=>sum+Math.hypot(a[0]-b[0],a[1]-b[1]),0);
    assert.equal(length,4*m.doc.paper.width);
    if(!m.oblique)assert.equal(border.length,n*4);
    assert.equal(m.surface.triangles.length,300);
    assert.ok(m.maxDepth<=20);
    assert.equal(m.doc.paper.width,m.doc.paper.height);
    assert.ok(Math.abs(m.surface.triangles.reduce((s,t)=>s+t.depth,0)-4*n*n)<1e-7);
  }
  assert.equal(generateNumberOrigami('2026').divisions,24);
  assert.match(numberGridGuide(32),/对折 5 次/);
  assert.match(numberGridGuide(24),/3 份.*3 次/);
});

test('低于搜索范围、不是可选倍数、非整数和过大等分均拒绝，不静默切换方案',()=>{
  for(const n of [0,1,18,23,24.5,29,31,33,NaN,Infinity]){
    assert.throws(()=>generateNumberOrigami('2026',undefined,undefined,n),/等分/);
  }
  assert.throws(()=>generateNumberOrigami('4881',undefined,undefined,24),/等分/);
  assert.ok(generateNumberOrigami('4881').divisions>=25);
});
