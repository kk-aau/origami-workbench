import assert from 'node:assert/strict';
import test from 'node:test';
import {readNativeSave,rememberLibrarySave,rememberNativeSave} from '../../src/app/nativeSaveReceipt';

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
