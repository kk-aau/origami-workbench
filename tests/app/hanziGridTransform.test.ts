import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,gridBits} from '../../src/app/hanziGrid';
import {mirrorEdit,reflectGlyph,translateGlyph} from '../../src/app/hanziGridTransform';

test('半格平移可撤回，任何边缘裁切都拒绝且不环绕',()=>{
  const rows=['0000','0180','0c20','0000'];
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
    const moved=translateGlyph(rows,dx,dy)!;
    assert.deepEqual(translateGlyph(moved,-dx,-dy),rows);
  }
  assert.deepEqual(translateGlyph(rows,-1,1),['0000','0000','1800','c200']);
  for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2],[0,0.5],[100,0]]){
    assert.equal(translateGlyph(rows,dx,dy),null);
  }
  assert.deepEqual(translateGlyph(blankRows(3),5,-7),blankRows(3));
  assert.deepEqual(rows,['0000','0180','0c20','0000']);
});

test('翻转同时改变三角朝向，覆盖全部 16 种掩码',()=>{
  const rows=['1248','0000','0000','0000'];
  assert.equal(reflectGlyph(rows,'horizontal')[0],'2481');
  assert.equal(reflectGlyph(rows,'vertical')[3],'4218');
  for(const axis of ['horizontal','vertical'] as const){
    for(let i=0;i<16;i++){
      const one=[i.toString(16)],flipped=reflectGlyph(one,axis);
      assert.equal(gridBits[parseInt(flipped[0],16)],gridBits[i]);
      assert.deepEqual(reflectGlyph(flipped,axis),one);
    }
  }
});

test('只镜像本笔增删，保留交叉处旧笔与其它笔画',()=>{
  const before=['401','800','002'],after=['601','800','002'];
  const result=mirrorEdit(before,after,'x');
  assert.deepEqual(result,['609','800','002']);
  assert.deepEqual(mirrorEdit(result,after,'x'),before);
  assert.deepEqual(mirrorEdit(before,after,'none'),after);
  assert.deepEqual(mirrorEdit(before,before,'xy'),before);
  assert.deepEqual(after,['601','800','002']);
});

test('原笔反向修改两个镜像三角时，两侧直接编辑优先',()=>{
  assert.deepEqual(mirrorEdit(['08','00'],['20','00'],'x'),['20','00']);
  assert.deepEqual(mirrorEdit(['08','40'],['20','40'],'xy'),['20','40']);
  assert.deepEqual(mirrorEdit(['2'],['8'],'xy'),['8']);
});

test('奇数中心与偶数中缝按整图对称，支持 12、13 格的 v2 半格图',()=>{
  assert.deepEqual(mirrorEdit(blankRows(3),['000','030','000'],'xy'),['000','0f0','000']);
  assert.deepEqual(mirrorEdit(blankRows(2),['10','00'],'y'),['10','40']);
  for(const n of [24,26]){
    const before=blankRows(n),after=before.slice(),half=n/2;
    const pad='0'.repeat(half-1);
    after[half-1]=pad+'30'+pad;
    const expected=before.slice();
    expected[half-1]=pad+'39'+pad;
    expected[half]=pad+'6c'+pad;
    assert.deepEqual(mirrorEdit(before,after,'xy'),expected);
    assert.deepEqual(mirrorEdit(after,before,'xy'),before);
  }
});
