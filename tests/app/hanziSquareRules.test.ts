import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readRegions,snapVertex,type GridVertex} from '../../src/app/hanziGridShape';
import {draftSegmentError,squareEdgeError,squarePointAllowed} from '../../src/app/hanziSquareRules';

test('方正可从全部 1201 个交点起笔，不能跨两种网系或选半格边中点',()=>{
  let count=0;
  for(let i=0;i<=48;i++)for(let j=0;j<=48;j++){
    const p:GridVertex=[i/4,j/4];
    const expected=snapVertex(...p,12);
    assert.equal(squarePointAllowed(p),expected.every((v,k)=>v===p[k]));
    if(squarePointAllowed(p))count++;
  }
  assert.equal(count,1201);
  assert.ok(draftSegmentError([],[-.25,.25],true));
  assert.ok(draftSegmentError([[0,0]],[.25,.25],true));
  assert.equal(draftSegmentError([[0,0]],[.25,.25],false),'');
});

test('方正保留横竖及两侧全部允许斜率，拒绝重复点与任意斜率',()=>{
  for(const x of [6,6.25])for(const sx of [-1,1])for(const sy of [-1,1]){
    for(const [dx,dy] of [[0,.5],[2,0],[.5,.5],[.5,1],[3,1.5]])
      assert.equal(squareEdgeError([x,x],[x+sx*dx,x+sy*dy]),'');
    for(const [dx,dy] of [[0,0],[1.5,.5],[2,1.5],[1,.75]])
      assert.ok(squareEdgeError([x,x],[x+sx*dx,x+sy*dy]));
  }
});

test('方正检查闭合边、切换前的已选边及自交，自由模式和旧稿保留任意角度',()=>{
  const points:GridVertex[]=[[0,0],[3,0],[3,1]];
  assert.ok(draftSegmentError(points,points[0],true));
  assert.equal(draftSegmentError(points,points[0],false),'');
  assert.deepEqual(readRegions([[points]],12),[[points]]);
  assert.ok(draftSegmentError([[0,0],[3,1]],[3,2],true));
  assert.ok(draftSegmentError([[0,0],[2,2],[0,2]],[2,0],true));
  assert.equal(draftSegmentError([...points,[0,1]],points[0],true),'');
  const centers:GridVertex[]=[[.25,.25],[1.25,.25],[1.25,.75]];
  assert.equal(draftSegmentError(centers,centers[0],true),'');
});
