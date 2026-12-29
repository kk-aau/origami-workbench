import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reliefText} from '../../src/app/reliefText';
import {RELIEF_HEIGHT} from '../../src/app/reliefGrid';

test('6.849 preserves the decimal point and one-cell spacing',()=>{
  const grid=reliefText('6.849');
  assert.deepEqual(grid.cells.map(row=>row.join('')),[
    '1110000011101010111',
    '1000000010101010101',
    '1110000011101110111',
    '1010000010100010001',
    '1110010011100010111',
  ]);
  assert.deepEqual(reliefText('６．８４９',2).cells,grid.cells.map(row=>row.map(v=>2*v)));
});

test('lines are left-aligned with blank margins, case folded and spaces preserved',()=>{
  const grid=reliefText('ａ　B\r\nc',2);
  assert.deepEqual(grid,reliefText('A b\nC',2));
  assert.equal(grid.width,11);
  assert.equal(grid.height,11);
  assert.ok(grid.cells[5].every(v=>v===0));
  assert.ok(grid.cells.slice(6).every(row=>row.slice(3).every(v=>v===0)));
  for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?:+-'){
    assert.ok(reliefText(c).cells.flat().includes(1));
  }
});

test('invalid text, excessive dimensions and unprintable levels fail clearly',()=>{
  for(const s of ['','　\n '])assert.throws(()=>reliefText(s),/请输入/);
  for(const s of ['中文','ß','😀'])assert.throws(()=>reliefText(s),/不支持/);
  for(const level of [0,-1,1.5,NaN,Infinity,RELIEF_HEIGHT+1])assert.throws(()=>reliefText('A',level),/高度/);
  assert.equal(reliefText('A'.repeat(16),RELIEF_HEIGHT).width,63);
  assert.throws(()=>reliefText('A'.repeat(17)),/行数和列数/);
  assert.throws(()=>reliefText('A\n'.repeat(10)),/行数和列数/);
  assert.throws(()=>reliefText('a'.repeat(100000)),/过长/);
});
