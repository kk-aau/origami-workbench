import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateNumberOrigami,parseNumberOrigami,priorNumberMaterial,type NumberOrigamiModel} from '../../src/app/numberOrigami';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {assembleNumberOrigami,readNumberDesign} from '../../src/app/numberOrigamiPaper';
import {findNumberLayout} from '../../src/app/numberOrigamiSearch';
import {numberShortcutGuide} from '../../src/app/numberOrigamiShortcutGuide';
import {exportDocument,importDocument} from '../../src/core/formats';

function roundTrip(model:NumberOrigamiModel){
  const {text}=exportDocument(model.doc,'json');
  assert.ok(!text.includes('shortcutGuide'));
  const doc=importDocument(text,'json').doc;
  const saved=readNumberDesign(doc);
  assert.ok(saved);
  assert.deepEqual(numberShortcutGuide(saved.model),numberShortcutGuide(model));
  return saved;
}

test('8008 的同一格色界可由两侧折棱显色，方向和山谷随原纸布局变化',()=>{
  const grid=findNumberLayout(parseNumberOrigami('8008').rows,unpackNumberLayout('8008',24));
  assert.ok(grid);
  const old=assembleNumberOrigami('8008',grid);
  assert.deepEqual(numberShortcutGuide(old),[
    {edge:[1,3,1,4],folds:[['V',22,17,22,16],['M',23,12,23,13]]},
  ]);
  assert.ok(roundTrip(old).layout);
  const compact=priorNumberMaterial('8008',21);
  assert.deepEqual(numberShortcutGuide(compact),[
    {edge:[5,1,5,2],folds:[['M',1,2,1,3]]},
    {edge:[5,1,6,1],folds:[['V',1,6,0,6],['M',7,8,7,9]]},
    {edge:[10,3,10,4],folds:[['M',20,18,20,19]]},
    {edge:[9,4,10,4],folds:[['V',21,15,20,15]]},
  ]);
  roundTrip(compact);
  const next=generateNumberOrigami('8008',undefined,undefined,21);
  assert.ok(numberShortcutGuide(next).some(s=>s.edge.join()==='5,1,6,1'));
  roundTrip(next);
});

test('9053 的斜折投影中，被下层纸边覆盖的异色分界不标为纯折棱',()=>{
  const model=priorNumberMaterial('9053',22);
  // At x=8, y=1..2 the two visible faces change colour, but a third
  // hidden face contributes a paper edge across both overlay intervals.
  assert.notEqual(model.rows[1][7],model.rows[1][8]);
  assert.deepEqual(numberShortcutGuide(model),[
    {edge:[1,1,1,2],folds:[['M',1,15,1,14]]},
    {edge:[12,1,13,1],folds:[['V',17,16,17,15]]},
    {edge:[14,1,14,2],folds:[['M',21,12,21,11]]},
  ]);
  assert.ok(roundTrip(model).oblique);
  const current=generateNumberOrigami('9053',undefined,undefined,22);
  assert.ok(roundTrip(current).oblique);
});

test('根式旧工程和缺少标注的预览不推测色界',()=>{
  const model=generateNumberOrigami('0284',undefined,undefined,27);
  assert.ok((model.doc.metadata!.numberOrigami as {turns:unknown[]}).turns.length);
  assert.deepEqual(numberShortcutGuide(model),[]);
  assert.ok(roundTrip(model).oblique);
  assert.deepEqual(numberShortcutGuide({...model,shortcutGuide:undefined}),[]);
});
