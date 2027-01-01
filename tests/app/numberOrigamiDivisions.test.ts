import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hasNumberLayout,hasObliqueParts,numberDivisionChoices,numberDivisionFactors,numberGridGuide,shortcutRecipe,recommendNumberSide,refinedSide,reflowSide} from '../../src/app/numberOrigamiDivisions';
import {obliqueParts} from '../../src/app/numberObliqueParts';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {generateNumberOrigami} from '../../src/app/numberOrigami';

test('全部四位数字都有推荐网格，常规倍数之外仅开放两份已验证的 23 等分',()=>{
  assert.deepEqual(numberDivisionFactors,[2,3,5,7,9,11,13]);
  let total=0,optimizedTargets=0,layouts=0,originalTotal=0,newPairs=0;
  const primes:string[]=[];
  for(let i=0;i<10000;i++){
    const text=String(i).padStart(4,'0');
    const {min,max,options,recommended,verified,depths,optimized,originalDepths,previous}=numberDivisionChoices(text);
    total+=verified.length;layouts+=previous.optimized.length;
    originalTotal+=Object.keys(previous.depths).length;
    if(previous.optimized.length)optimizedTargets++;
    assert.ok(optimized.every(n=>verified.includes(n)&&(shortcutRecipe(text,n)||refinedSide(text,n)||reflowSide(text,n))),text);
    assert.ok(verified.includes(24),text);
    for(const n of verified){
      if(previous.depths[n]===undefined)newPairs++;
      else assert.ok(depths[n]<=previous.depths[n],text+' / '+n);
    }
    assert.ok(Object.keys(previous.depths).every(n=>verified.includes(Number(n))),text);
    if(options.includes(23))primes.push(text);
    for(const factor of [0,...numberDivisionFactors]){
      const filtered=options.filter(n=>!factor||n%factor===0);
      const active=recommendNumberSide(filtered,depths,optimized,originalDepths,previous);
      const prior=recommendNumberSide(filtered,previous.depths,previous.optimized,originalDepths);
      if(prior!==undefined){
        assert.ok(active!==undefined&&active<=prior,text+' / '+factor);
        assert.ok(depths[active]<=previous.depths[prior],text+' / '+factor);
      }
      const before=recommendNumberSide(filtered,originalDepths);
      if(!factor)assert.equal(active,recommended);
      if(active)assert.ok(filtered.includes(active)&&verified.includes(active),text);
      if(before!==undefined){
        assert.ok(active!==undefined&&active<=before,text+' / '+factor);
        assert.ok(depths[active]<=originalDepths[before],text+' / '+factor);
      }
    }
    assert.ok(verified.includes(recommended),text);
    assert.ok(verified.every(n=>Number.isInteger(depths[n])&&depths[n]>0&&depths[n]<=20),text);
    assert.ok(depths[recommended]<=Math.min(...Object.values(depths))+2,text);
    assert.equal(options[0],min);
    assert.equal(max,32);
    assert.ok(verified.every(n=>options.includes(n)),text);
    assert.ok(options.every(n=>Number.isInteger(n)&&n>=min&&n<=max&&
      (numberDivisionFactors.some(d=>n%d===0)||(n===23&&optimized.includes(n)))),text);
    if(optimized.includes(recommended))assert.ok(shortcutRecipe(text,recommended)||refinedSide(text,recommended)||reflowSide(text,recommended));
    else if(hasNumberLayout(text,recommended))assert.equal(unpackNumberLayout(text,recommended).side,recommended);
    else{
      assert.ok(hasObliqueParts(text,recommended));
      assert.equal(obliqueParts(text,recommended)[0].side,recommended);
    }
  }
  assert.deepEqual(primes,['0881','8888']);
  assert.deepEqual([originalTotal,optimizedTargets,layouts],[18594,2019,2063]);
  assert.ok(newPairs>0);
  assert.equal(total,originalTotal+newPairs);
});

test('2026 可以用不同的真实等分生成，不能只给相同的 CP 重新编号',()=>{
  const sizes=[22,24,25,26,27,28,30,32];
  assert.equal(numberDivisionChoices('２０２６').recommended,22);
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
  assert.equal(generateNumberOrigami('2026').divisions,22);
  assert.match(numberGridGuide(32),/对折 5 次/);
  assert.match(numberGridGuide(24),/3 份.*3 次/);
});

test('低于搜索范围、不是可选倍数、非整数和过大等分均拒绝，不静默切换方案',()=>{
  for(const n of [0,1,18,23,24.5,29,31,33,NaN,Infinity]){
    assert.throws(()=>generateNumberOrigami('2026',undefined,undefined,n),/等分/);
  }
  assert.throws(()=>generateNumberOrigami('4881',undefined,undefined,23),/等分/);
  assert.equal(generateNumberOrigami('4881',undefined,undefined,24).maxDepth,14);
  assert.equal(generateNumberOrigami('4881').divisions,24);
});
