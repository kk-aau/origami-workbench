import assert from 'node:assert/strict';
import {test} from 'node:test';
import {growNumberLayout} from '../../src/app/numberOrigamiGrow';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {digitRandom,digitTarget} from '../../src/app/numberOrigamiSearch';
import {assembleNumberOrigami} from '../../src/app/numberOrigamiPaper';
import {analyzeNumberOrigami} from '../../src/app/numberOrigamiAnalysis';

test('数字折纸从 24 等分逐级扩展到偶数目标，保留整张纸和正确显色',()=>{
  const text='1234',rows=digitTarget(text).rows;
  const source=unpackNumberLayout(text,24),snapshot=structuredClone(source);
  for(const side of [26,28,30,32]){
    const messages:string[]=[];
    const layout=growNumberLayout(rows,source,side,digitRandom(1245),msg=>messages.push(msg));
    assert.ok(layout, String(side));
    assert.equal(layout.lattice.side,side);
    assert.ok(messages.length>0);
    assert.equal(layout.mesh.missing,0);
    assert.equal(layout.mesh.regions.length,300);
    assert.ok(layout.mesh.peak<=20);
    assert.equal(layout.mesh.over20,0);
    assert.equal(layout.orders.flat().length,4*side*side);
    for(const [k,{x,y}] of layout.mesh.regions.entries()){
      assert.equal(Boolean(layout.mesh.front[layout.orders[k][0]]),rows[y][x]==='#');
    }
    const model=assembleNumberOrigami(text,layout);
    const result=analyzeNumberOrigami({doc:model.doc});
    assert.equal(result?.geometry.status,'ready');
    assert.equal(result?.layers.status,'solved');
    assert.deepEqual(source,snapshot);
  }
});

test('拒绝缩小、同尺寸、奇偶不一致、越界和几何损坏的布局',()=>{
  const text='0000',rows=digitTarget(text).rows;
  const source=unpackNumberLayout(text,24);
  for(const side of [22,24,25,26.5,33,34,NaN]){
    assert.equal(growNumberLayout(rows,source,side,digitRandom(0)),null);
  }
  source.centers[0]=[-2,-2];
  assert.equal(growNumberLayout(rows,source,26,digitRandom(0)),null);
});
