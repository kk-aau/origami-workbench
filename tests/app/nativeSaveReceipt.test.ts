import assert from 'node:assert/strict';
import test from 'node:test';
import {readNativeSave,rememberLibrarySave,rememberNativeSave} from '../../src/app/nativeSaveReceipt';

test('创作工具取消保存保留上次回执，切换生成结果后与原结果、作品和折痕的回执隔离',()=>{
  const owner='generation-a',next='generation-b';
  const saved={status:'saved',path:'D:/examples/a.zhezhi.json'};
  const cancelled={status:'cancelled',path:'D:/examples/b.zhezhi.json'};
  rememberNativeSave(cancelled,'generate-file',owner);
  assert.equal(readNativeSave('generate-file',owner),undefined);
  rememberNativeSave(saved,'generate-file',owner);
  const previous=readNativeSave('generate-file',owner);
  assert.equal(previous?.path,saved.path);
  assert.equal(readNativeSave('crease-file',owner),undefined);
  assert.equal(readNativeSave('artwork-file',owner),undefined);
  assert.equal(readNativeSave('generate-file',next),undefined);
  rememberNativeSave(cancelled,'generate-file',next);
  rememberLibrarySave('generate-file',next);
  assert.equal(readNativeSave('generate-file',owner),previous);
  assert.equal(readNativeSave('generate-file',next),undefined);
  rememberNativeSave({status:'saved',path:cancelled.path},'generate-file',next);
  assert.equal(readNativeSave('generate-file',next)?.path,cancelled.path);
  assert.equal(readNativeSave('generate-file',owner),undefined);
});

test('数字设计选址保存允许宿主明确返回空绑定，不能接收其他工程的绑定',()=>{
  const result={status:'saved',path:'D:/test/2026.zhezhi.json',binding:null};
  rememberNativeSave(result,'generate-file','paper-a');
  assert.equal(readNativeSave('generate-file','paper-a')?.path,result.path);
  rememberNativeSave({...result,binding:'wrong-identity'},'generate-file','paper-b');
  assert.equal(readNativeSave('generate-file','paper-b'),undefined);
  assert.equal(readNativeSave('generate-file','paper-a')?.path,result.path);
});

test('a committed file receipt is scoped to both its route and its active binding',()=>{
  const accepted={status:'saved',binding:'receipt-a',path:'D:/examples/saved.zcp'};
  const before=Date.now();
  rememberNativeSave(accepted,'crease-file',accepted.binding);
  const current=readNativeSave('crease-file',accepted.binding);
  assert.ok(current&&current.savedAt>=before&&current.savedAt<=Date.now());
  assert.equal(current.path,accepted.path);
  assert.equal(readNativeSave('crease-file','other'),undefined);
  assert.equal(readNativeSave('crease-library',accepted.binding),undefined);
  assert.equal(readNativeSave('practice',accepted.binding),undefined);
  // Replacing a file never creates a list of previously saved paths.
  rememberNativeSave({...accepted,binding:'receipt-b',path:'D:/examples/second.zcp'},'crease-file','receipt-b');
  assert.equal(readNativeSave('crease-file',accepted.binding),undefined);
});

test('cancellation, validation, stale work, backup exports and browser downloads preserve the previous receipt',()=>{
  const saved={status:'saved',binding:'receipt-d',path:'D:/examples/original.zds'};
  rememberNativeSave(saved,'diagram-file','receipt-d');
  const previous=readNativeSave('diagram-file','receipt-d');
  assert.ok(previous);
  for(const status of ['cancelled','browser','obsolete','failed','exported','verified']){
    rememberNativeSave({...saved,status,path:'D:/examples/other.zds'},'diagram-file','receipt-d');
    assert.equal(readNativeSave('diagram-file','receipt-d'),previous);
  }
  rememberNativeSave({...saved,path:''},'diagram-file','receipt-d');
  rememberNativeSave({...saved,binding:'stale'},'diagram-file','receipt-d');
  rememberNativeSave(saved,'diagram-file',undefined);
  assert.equal(readNativeSave('diagram-file','receipt-d'),previous);
});

test('library saves have no path, and a pending location, practice or missing id never gets a receipt',()=>{
  for(const scope of ['diagram-library','design-library','crease-library','artwork-library']){
    rememberLibrarySave(scope,'entry');
    assert.equal(readNativeSave(scope,'entry')?.path,'');
    assert.equal(readNativeSave(scope,'other'),undefined);
    rememberNativeSave({status:'saved',path:'private'},scope,'entry');
    assert.equal(readNativeSave(scope,'entry')?.path,'');
  }
  for(const scope of ['precrease-library','practice','unknown',undefined]){
    rememberLibrarySave(scope,'entry');
    rememberNativeSave({status:'saved',path:'private'},scope,'entry');
    assert.equal(readNativeSave(scope,'entry'),undefined);
  }
  rememberLibrarySave('diagram-library',null);
  assert.equal(readNativeSave('diagram-library',null),undefined);
});
