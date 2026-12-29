import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mazeAlphabet,mazeText} from '../../src/app/mazeText';
import {readMazeGrid} from '../../src/app/mazeGrid';

test('maze text matches public examples, including zero-width digits',()=>{
  assert.deepEqual(mazeText('1'),{width:0,height:2,rows:['','|','','|','']});
  assert.equal(mazeText('１２３').rows.join('!'),'x-x-!|x|x|!x-x-!||xx|!x-x-');
  assert.equal(mazeText('ａ　Ａ').rows.join('!'),'-xx-!||x||!-xx-!||x||!xxxx');
  assert.equal(mazeText(' A ').rows.join('!'),'x-x!x||x!x-x!x||x!xxx');
});

test('maze text preserves blank lines and left-aligns narrower lines',()=>{
  assert.equal(mazeText('A\r\nI').rows.join('!'),'-x!||x!-x!||x!xx!xxx!--!x|x!xx!x|x!--');
  assert.equal(mazeText('A\n\nA').rows.join('!'),'-!||!-!||!x!xx!x!xx!x!xx!x!xx!-!||!-!||!x');
  assert.equal(mazeText('\nA\n').height,8);
});

test('maze alphabet supports both cases and rejects unsupported characters',()=>{
  for(const c of mazeAlphabet.trim().replace(' ','')){
    const grid=mazeText(c);
    assert.deepEqual(mazeText(c.toLowerCase()),grid);
    assert.deepEqual(readMazeGrid(grid.rows),grid);
    assert.match(grid.rows.join(''),/[-|]/);
  }
  assert.deepEqual(mazeText(' '),{width:0,height:2,rows:['','x','','x','']});
  assert.deepEqual(mazeText('　\n '),{width:0,height:5,rows:['','x','','x','','x','','x','','x','']});
  for(const invalid of ['','\n','中文','A!','ß','👋'])assert.throws(()=>mazeText(invalid));
});

test('maze text checks side and junction limits before drawing',()=>{
  assert.equal(mazeText('1'.repeat(129)).width,128);
  assert.throws(()=>mazeText('1'.repeat(130)));
  assert.throws(()=>mazeText('A'.repeat(60).concat('\n').repeat(12)));
  assert.throws(()=>mazeText('1'.repeat(100000)));
});
