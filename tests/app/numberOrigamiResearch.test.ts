import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAngleNumber,generateNumberBase,generateNumberOrigami} from '../../src/app/numberOrigami';
import {numberAngleOptions,numberDivisionChoices,usesNumberBisector} from '../../src/app/numberOrigamiDivisions';
import {numberFoldPositions,numberLayerDistribution,numberTurnPins} from '../../src/app/numberOrigamiDisplay';
import {numberShortcutGuide} from '../../src/app/numberOrigamiShortcutGuide';
import {numberFamilies,numberFamilyCells} from '../../src/app/numberOrigamiFamilyIndex';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {exportDocument,importDocument} from '../../src/core/formats';
import {applyNumberFan} from '../../src/app/numberOrigamiFan';
import {fanRecipe} from '../../scripts/number-proof/fanRecipe';
import {generateObliqueNumber} from '../../src/app/numberOblique';
import type {NumberNet} from '../../src/app/numberObliqueNet';
import {replayNumberDesign} from '../../scripts/number-proof/replay';

test('4881 的末笔改由整段折棱显色，24 等分首次形成完整覆盖',()=>{
  const m=generateNumberOrigami('4881');
  assert.deepEqual([m.divisions,m.maxDepth],[24,14]);
  assert.deepEqual(numberShortcutGuide(m),[{edge:[14,4,15,4],folds:[['V',0,13,1,13]]}]);
  assert.equal(numberDivisionChoices('4881').previous.depths[24],undefined);
  assert.equal(generateNumberBase('4881',25).maxDepth,15);
  const proof=replayNumberDesign(Buffer.from(exportDocument(m.doc,'json').text));
  assert.deepEqual(proof.exactPeakArea,['9','0','4']);
  assert.equal(proof.materialArea,576);
  assert.equal(proof.non45,9);
});

test('2027 的最厚区按真实分区计面积，同峰的角平分线保持同一厚区面积',()=>{
  const m=generateNumberOrigami('２０２７'),old=generateNumberBase('2027',20),alt=generateAngleNumber('2027',20);
  assert.equal(m.divisions,20);
  const area=(model:typeof m)=>75*numberLayerDistribution(model).shares[model.maxDepth-1];
  assert.ok(Math.abs(area(old)-25/42)<1e-8);
  assert.ok(Math.abs(area(m)-269/840)<1e-8);
  assert.ok(Math.abs(area(alt)-area(m))<1e-8);
  assert.deepEqual([m.maxDepth,alt.maxDepth],[12,12]);
  assert.deepEqual(numberFoldPositions(alt).lines.filter(l=>l.bisector).map(l=>l.bisector),[22.5,22.5]);
  assert.deepEqual(numberTurnPins(alt).map(({x,y})=>[x,y]),[['20','10−√2'],['20','8+√2']]);
  assert.deepEqual(numberTurnPins(m),[]);
  assert.notDeepEqual(m.doc.segments,alt.doc.segments);
  const {exactPeakArea}=replayNumberDesign(Buffer.from(exportDocument(alt.doc,'json').text),true);
  assert.deepEqual(exactPeakArea,['269','0','840']);
  assert.throws(()=>generateAngleNumber('2027',18),/角平分/);
  assert.throws(()=>generateAngleNumber('277',20),/4 位/);
});

test('同一网格的扇形生成从几何增删边重算，不修改原母本',()=>{
  for(const [text,n] of [['2027',20],['4881',24],['4041',24]] as const){
    const m=generateNumberOrigami(text,undefined,undefined,n),before=structuredClone(m.doc);
    const alt=generateAngleNumber(text,n);
    const recipe=fanRecipe(m,alt.doc.metadata!.numberOrigami as unknown as NumberNet);
    const again=generateObliqueNumber(text,applyNumberFan(m,recipe));
    assert.ok(again);
    assert.equal(again.maxDepth,alt.maxDepth);
    assert.deepEqual(again.rows,m.rows);
    assert.deepEqual(m.doc,before);
    assert.throws(()=>applyNumberFan(m,[[-1],[],[]]));
    assert.throws(()=>applyNumberFan(m,[[0,0],[],[]]));
    assert.throws(()=>applyNumberFan(m,[[],[],[[0,10000000]]]));
  }
});

test('全部四位数字的默认值与 24 等分均在 14 层以内，角平分线备选保持同峰',()=>{
  let primary=0,extra=0;
  for(let id=0;id<10000;id++){
    const text=String(id).padStart(4,'0'),{depths,verified,recommended}=numberDivisionChoices(text);
    const native=verified.filter(n=>usesNumberBisector(text,n)),items=numberAngleOptions(text);
    assert.ok(native.includes(24)||items.some(item=>item.side===24),text);
    assert.ok(depths[24]<=14&&depths[recommended]<=14,text);
    assert.equal(new Set(items.map(a=>a.side)).size,items.length);
    for(const {side,peak} of items){
      assert.ok(verified.includes(side)&&!native.includes(side),text);
      assert.equal(peak,depths[side],text+' / '+side);
    }
    primary+=native.length;extra+=items.length;
  }
  assert.ok(primary>0&&extra>0);
});

test('6032 保留原先的 22 等分，重接纸边后降低峰值且有角平分线备选',()=>{
  const m=generateNumberOrigami('6032');
  assert.deepEqual([m.divisions,m.maxDepth],[22,14]);
  assert.equal(generateNumberBase('6032',22).maxDepth,15);
  assert.equal(generateAngleNumber('6032',22).maxDepth,14);
  assert.ok(Math.abs(numberLayerDistribution(m).shares[13]*75-1.25)<1e-8);
});

test('旧设计、指定等分与自动布局隔离，改动任何一份都不影响另一份',()=>{
  const previous=generateNumberBase('2026',24);
  const saved=exportDocument(previous.doc,'json').text;
  const auto=generateNumberOrigami('2026');
  assert.deepEqual([auto.divisions,auto.maxDepth],[22,13]);
  const original=openNumberDesign(importDocument(saved,'json').doc);
  assert.deepEqual([original.divisions,original.maxDepth],[24,14]);
  assert.deepEqual(JSON.parse(exportDocument(original.doc,'json').text),JSON.parse(saved));
  assert.equal(exportDocument(original.doc,'cp',{cpCoordinates:'original'}).text,
    exportDocument(previous.doc,'cp',{cpCoordinates:'original'}).text);
  assert.equal(generateNumberOrigami('2026',undefined,undefined,24).divisions,24);
  const angle=generateAngleNumber('2026',22);
  const record=angle.doc.metadata!.numberOrigami as unknown as NumberNet;
  assert.ok(record.turns);
  record.turns[0][1][0][0]+=1;
  assert.throws(()=>openNumberDesign(angle.doc));
  assert.equal(exportDocument(previous.doc,'json').text,saved);
  assert.equal(generateAngleNumber('2026',22).maxDepth,13);
});

test('标记同组实际会换色的格子，列从零开始并保留前导零',()=>{
  const group=(t:string)=>numberFamilies().find(f=>f.states[0]===t)!;
  assert.deepEqual(numberFamilyCells(group('8888').states),[{x:2,y:1},{x:10,y:1}]);
  assert.deepEqual(numberFamilyCells(group('2026').states),[{x:12,y:3}]);
  assert.deepEqual(numberFamilyCells(['0376','8376']),numberFamilyCells(group('8376').states));
  assert.deepEqual(numberFamilyCells(['1111']),[]);
  assert.deepEqual(numberFamilyCells([]),[]);
});
