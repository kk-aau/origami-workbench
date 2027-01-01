import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateNumberOrigami,generateAngleNumber,numberStandardMaterial,priorNumberMaterial} from '../../src/app/numberOrigami';
import {numberDivisionChoices,numberAngleOptions,reflowSide} from '../../src/app/numberOrigamiDivisions';
import {prepareNumberLoad,measureNumberLoad} from '../../src/app/numberOrigamiLoad';
import {improveNumberOrder} from '../../src/app/numberOrigamiPressure';
import {numberMarkingGuide} from '../../src/app/numberOrigamiMarking';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';

test('原纸布局不动时，2026 的折口重排减少近距同向折及夹纸折口长度',()=>{
  const model=numberStandardMaterial('2026',22);
  const before=structuredClone(model);
  const next=improveNumberOrder(model);
  assert.deepEqual(model,before);
  assert.deepEqual(next.rows,before.rows);
  const raw=measureNumberLoad(prepareNumberLoad(model)),now=measureNumberLoad(prepareNumberLoad(next));
  for(const k of ['length','peak','peakArea','concentration','high','faces','junctions'] as const)
    assert.equal(now[k],raw[k],k);
  for(const k of ['near','same','nest','maxInside','weighted','weighted2','closePairs','closeLength','wrapLength'] as const)
    assert.ok(now[k]<=raw[k]+1e-8,k);
  assert.ok(now.wrapLength<raw.wrapLength);
  assert.ok(now.closePairs===0&&raw.closePairs>0);
  assert.equal(now.repaint,0);
  assert.deepEqual(next.foldLoad,{maxInside:now.maxInside,nest:now.nest,near:now.near,closePairs:now.closePairs});
  assert.deepEqual(openNumberDesign(next.doc).rows,next.rows);
});

test('改折前后相同字稿、同一纸幅，旧稿单独恢复，减少真实峰值',()=>{
  for(const [text,n,was,peak] of [['0478',22,20,17],['0562',22,18,15],['0917',20,15,13],['8977',20,18,16]] as const){
    const prior=priorNumberMaterial(text,n);
    const stored=structuredClone(prior.doc);
    const result=generateNumberOrigami(text,undefined,undefined,n);
    assert.deepEqual(prior.doc,stored);
    assert.deepEqual(result.rows,prior.rows);
    assert.equal(result.divisions,n);
    assert.equal(result.maxDepth,peak);
    assert.equal(numberDivisionChoices(text).depths[n],peak);
    assert.equal(reflowSide(text,n)?.[1],peak);
    assert.notDeepEqual(result.doc.segments,stored.segments);
    assert.equal(openNumberDesign(stored).maxDepth,was);
    assert.equal(openNumberDesign(result.doc).maxDepth,peak);
    assert.equal(measureNumberLoad(prepareNumberLoad(result)).peak,peak);
  }
});

test('角平分线改折有独立峰值，索引、几何和实际生成互相吻合',()=>{
  for(const [text,n,peak] of [['2774',21,12],['3774',21,12],['9997',22,13]] as const){
    assert.equal(numberDivisionChoices(text).depths[n],peak+1);
    assert.equal(numberAngleOptions(text).find(o=>o.side===n)?.peak,peak);
    const model=generateAngleNumber(text,n);
    assert.equal(model.maxDepth,peak);
    assert.ok(numberMarkingGuide(model).points.some(p=>p.kind==='bisector'));
    assert.equal(openNumberDesign(model.doc).maxDepth,peak);
  }
});

test('2027 自动使用新 20 格角平分线版，显式选同等分可免根式点',()=>{
  const primary=generateNumberOrigami('２０２７');
  const easy=generateNumberOrigami('2027',undefined,undefined,20);
  assert.deepEqual(generateAngleNumber('2027',20).doc,primary.doc);
  assert.notDeepEqual(easy.doc,primary.doc);
  const counts=(m:typeof primary)=>numberMarkingGuide(m).points.filter(p=>p.kind==='bisector').length;
  assert.deepEqual([counts(primary),counts(easy)],[2,0]);
  for(const m of [primary,easy]){
    assert.equal(m.divisions,20);
    assert.equal(m.maxDepth,11);
    assert.equal(openNumberDesign(m.doc).maxDepth,11);
  }
  const load=measureNumberLoad(prepareNumberLoad(primary));
  assert.deepEqual([load.maxInside,load.nest,load.closePairs],[2,2,0]);
  assert.ok(Math.abs(load.peakArea-.5365861213251009)<1e-8);
});
