import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNumberBase,generateNumberOrigami,parseNumberOrigami} from '../../src/app/numberOrigami';
import {numberDivisionChoices,recommendNumberSide} from '../../src/app/numberOrigamiDivisions';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {exportDocument,importDocument} from '../../src/core/formats';

const cases = [
  ['9053',22,12], ['8008',21,13], ['2027',20,12], ['2028',22,13],
  ['6053',21,14], ['6053',22,13], ['1779',22,14], ['4881',25,15],
  ['0881',23,14], ['8888',23,14], ['0007',22,14], ['0295',24,13],
] as const;
test('与试折布局逐项比对目标、面积、层厚和原坐标，保存后重开',()=>{
  for(const [text,n,depth] of cases){
    const choices=numberDivisionChoices(text);
    assert.ok(choices.verified.includes(n),text+' '+n);
    assert.equal(choices.depths[n],depth);
    const original=generateNumberOrigami(text,undefined,undefined,n);
    const doc=importDocument(exportDocument(original.doc,'json').text,'json').doc;
    const model=openNumberDesign(doc);
    assert.equal(model.divisions,n);
    assert.equal(model.maxDepth,depth);
    const {rows}=parseNumberOrigami(text);
    assert.equal(model.surface.triangles.length,300);
    for(const {x,y,dark} of model.surface.triangles)assert.equal(dark,rows[y][x]==='#');
    const regions=model.oblique?.regions??model.surface.triangles.map(r=>({...r,area:0.25}));
    assert.ok(Math.abs(regions.reduce((a,r)=>a+r.area,0)-75)<1e-8);
    assert.ok(Math.abs(regions.reduce((a,r)=>a+r.area*r.depth,0)-n*n)<1e-8);
    assert.deepEqual(model.doc.segments,original.doc.segments);
  }
});

test('自动选择让更小且更薄的方案可直接使用，手选与特殊等分不互相污染',()=>{
  assert.equal(numberDivisionChoices('９０５３').recommended,22);
  assert.equal(numberDivisionChoices('8008').recommended,21);
  assert.equal(numberDivisionChoices('2027').recommended,20);
  assert.equal(numberDivisionChoices('2026').recommended,22);
  assert.equal(generateNumberBase('9053',24).maxDepth,15);
  assert.equal(generateNumberOrigami('9053',undefined,undefined,24).maxDepth,14);
  for(const s of ['2026','0880','4881'])assert.throws(()=>generateNumberOrigami(s,undefined,undefined,23),/等分/);
});

test('镜像候选重建与本字解算互不改变原库材料',()=>{
  const before=generateNumberOrigami('3000',undefined,undefined,22);
  const zero=generateNumberOrigami('0006',undefined,undefined,22);
  assert.equal(zero.text,'0006');
  assert.equal(zero.maxDepth,14);
  assert.deepEqual(generateNumberOrigami('3000',undefined,undefined,22).doc,before.doc);
});

test('常用等分变薄后仍保留更薄的推荐，不把 23 等分强制设为默认',()=>{
  for(const [text,side,peak] of [['5439',25,14],['5795',25,14],['8316',26,15],['8748',25,15],['0881',24,14]] as const){
    const c=numberDivisionChoices(text);
    assert.equal(recommendNumberSide(c.verified,c.previous.depths,c.previous.optimized,c.originalDepths),side);
    assert.equal(c.previous.depths[side],peak);
    assert.ok(c.recommended<=side&&c.depths[c.recommended]<=peak);
    if(text==='0881')assert.notEqual(c.recommended,23);
    assert.ok(c.optimized.includes(text==='0881'?23:24));
  }
});
