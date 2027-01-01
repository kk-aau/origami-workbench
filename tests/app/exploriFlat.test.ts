import test from 'node:test';
import assert from 'node:assert/strict';
import {check22,creaseDoc22} from '../../src/app/explori/material';
import {inspect22} from '../../src/app/explori/flat';
import {polygonArea} from '../../src/core/geometry';
import type {Candidate22,Crease22,Point22} from '../../src/app/explori/protocol';

const candidate = (cp:Crease22[]):Candidate22=>({id:'fixture',n:2,symmetry:'diag',cp,tiles:[],tree:[[0,1,1]]});
const square:Crease22[] = [[1,0,0,1,0],[1,1,0,1,1],[1,1,1,0,1],[1,0,1,0,0]];

// ExplOri 2d.42, public edge numbering. The three undirected hinges are
// tested as folded hinges. Exact branch-order reference peak is 12.
function fourBranches() {
  const a=(Math.SQRT2-1)/2,b=Math.SQRT1_2;
  const points:Point22[]=[[0,0],[.5,.5],[0,1],[1,0],[1,1],[a,.5],[.5,a],[b,b],[b/2,b/2]];
  const edges:[number,number,Crease22[0]][]=[
    [0,3,1],[0,2,1],[1,2,3],[1,3,3],[2,4,1],[3,4,1],
    [5,1,2],[2,5,2],[0,5,2],[6,3,2],[6,1,2],[0,6,2],
    [7,3,2],[7,4,2],[2,7,2],[1,7,0],[0,8,3],[8,1,3],[8,6,0],[5,8,0],
  ];
  return candidate(edges.map(([u,v,k])=>[k,...points[u],...points[v]]));
}

test('方纸按毫米缩放，保留线序、未定铰线和展开参考线',()=>{
  const input=candidate([...square,[0,0,.5,1,.5],[2,0,0,1,1],[3,1,0,0,1],[4,.1,.4,.2,.3]]);
  const doc=creaseDoc22(input,250);
  assert.deepEqual(doc.paper,{width:250,height:250});
  assert.deepEqual(doc.segments.map(s=>s.assignment).join(''),'BBBBUMVF');
  assert.deepEqual(doc.segments.map(s=>s.angle),[0,0,0,0,null,-180,180,0]);
  assert.deepEqual(doc.segments[4].b,[250,125]);
  assert.equal(new Set(doc.segments.map(s=>s.id)).size,input.cp.length);
  assert.throws(()=>creaseDoc22(input,NaN));
  assert.throws(()=>creaseDoc22(candidate([[0,0,0,1.1,1]]),250));
});

test('只看原图保留未定线，补定后重算实际整纸层序且不改变平线',()=>{
  const input=candidate([...square,[0,0,.5,1,.5],[4,0,.25,1,.25]]);
  const original=inspect22(input,300,'original');
  assert.equal(original.geometry,'ready');
  assert.equal(original.layers,'unknown');
  assert.equal(original.maxDepth,undefined);
  assert.equal(original.cells,undefined);
  assert.ok(original.polygons?.length);
  const answer=inspect22(input,300,'assign');
  assert.equal(answer.layers,'solved',answer.message);
  assert.equal(answer.source,'assigned');
  assert.deepEqual(answer.changed,[4]);
  assert.equal(answer.maxDepth,2);
  assert.equal(answer.doc.segments[5].assignment,'F');
  assert.equal(input.cp[4][0],0);
  assert.equal(original.doc.segments[4].assignment,'U');
  assert.equal(answer.polygons!.reduce((area,poly)=>area+Math.abs(polygonArea(poly)),0),90000);
});

test('已指定的两种折向均由实际面法向认证，反转端点不换山谷',()=>{
  for(const kind of [2,3] as const) for(const reverse of [true,false]){
    const answer=inspect22(candidate([...square,[kind,reverse?1:0,.5,reverse?0:1,.5]]),200,'repair');
    assert.equal(answer.layers,'solved',answer.message);
    assert.equal(answer.maxDepth,2);
    assert.equal(answer.cells,1);
    assert.equal(answer.source,'original');
    assert.deepEqual(answer.changed,[]);
    assert.equal(answer.doc.segments[4].angle,kind===2?-180:180);
  }
});

test('2d.42 固定山谷不能补定，全折重配在独立副本通过 12 层峰值复核',()=>{
  const input=fourBranches(),before=structuredClone(input);
  const fixed=inspect22(input,200,'assign');
  assert.equal(fixed.layers,'no-solution',fixed.message);
  assert.equal(fixed.maxDepth,undefined);
  assert.deepEqual(fixed.changed,[]);
  const repaired=inspect22(input,200,'repair');
  assert.equal(repaired.layers,'solved',repaired.message);
  assert.equal(repaired.source,'reassigned');
  assert.equal(repaired.maxDepth,12);
  assert.ok(repaired.cells!>0);
  assert.deepEqual(input,before);
  const cp:Crease22[]=input.cp.map(([kind,...xy],i)=>{
    const line=repaired.doc.segments[i],original=fixed.doc.segments[i];
    assert.deepEqual([line.id,line.a,line.b],[original.id,original.a,original.b]);
    assert.equal(repaired.changed.includes(i),original.assignment!==line.assignment);
    if(kind===1)assert.equal(line.assignment,'B');
    else assert.ok(line.assignment==='M'||line.assignment==='V');
    return [line.assignment==='M'?2:line.assignment==='V'?3:1,...xy];
  });
  assert.equal(inspect22(candidate(cp),200,'original').maxDepth,12);
});

test('已知可行分配去掉三个方向后只补未定线，保留指定山谷',()=>{
  const input=fourBranches();
  input.cp[2][0]=2;
  input.cp[6][0]=3;
  const fixed=inspect22(input,200,'assign');
  assert.equal(fixed.layers,'solved',fixed.message);
  assert.equal(fixed.maxDepth,12);
  assert.deepEqual(fixed.changed,[15,18,19]);
});

test('3b.247 全部指定时先保留无解证据，只有明确重配才生成可核验的 10 层副本',()=>{
  const a=Math.SQRT2-1,b=Math.SQRT1_2;
  const points:Point22[]=[[0,0],[a,a],[0,1],[a,1-a],[1,0],[1,1],[a/2,.5],[b,1-b],[b,b]];
  const edges:[number,number,Crease22[0]][]=[
    [0,1,3],[0,4,1],[0,2,1],[1,3,3],[2,3,3],[2,5,1],[4,5,1],[0,6,2],[6,1,2],
    [6,3,2],[2,6,2],[2,8,2],[3,8,3],[1,7,3],[0,7,2],[8,5,2],[7,4,2],[7,8,2],
  ];
  const input=candidate(edges.map(([u,v,k])=>[k,...points[u],...points[v]]));
  for (const mode of ['original','assign'] as const) {
    const checked=inspect22(input,300,mode);
    assert.equal(checked.geometry,'ready');
    assert.equal(checked.layers,'no-solution');
    assert.deepEqual(checked.changed,[]);
    assert.equal(checked.source,'original');
  }
  const answer=inspect22(input,300,'repair');
  assert.equal(answer.layers,'solved',answer.message);
  assert.equal(answer.source,'reassigned');
  assert.ok(answer.changed.length>=4);
  assert.equal(answer.maxDepth,10);
});

test('分面切开一条未定铰线时只回写一次原始索引',()=>{
  const input=candidate([...square,[4,.5,0,.5,1],[0,0,.5,1,.5]]);
  const answer=inspect22(input,200,'assign');
  assert.equal(answer.layers,'solved',answer.message);
  assert.equal(answer.doc.segments.length,input.cp.length);
  assert.deepEqual(answer.changed,[5]);
  assert.equal(answer.maxDepth,2);
});

test('悬空折线不能用重新配色解决，也不发布峰值',()=>{
  const answer=inspect22(candidate([...square,[0,.5,0,.5,.5]]),200,'repair');
  assert.equal(answer.geometry,'invalid');
  assert.equal(answer.layers,'unknown');
  assert.equal(answer.maxDepth,undefined);
  assert.equal(answer.polygons,undefined);
});

test('手动停止会实际终止工作线程，已取消的请求不会启动计算',async()=>{
  const saved=globalThis.Worker;
  let started=0,stopped=0;
  class PendingWorker {
    postMessage(){started++;}
    terminate(){stopped++;}
  }
  try {
    globalThis.Worker=PendingWorker as unknown as typeof Worker;
    const controller=new AbortController();
    const run=check22(fourBranches(),200,'repair',controller.signal);
    controller.abort();
    await assert.rejects(run,{name:'AbortError'});
    await assert.rejects(check22(fourBranches(),200,'repair',controller.signal),{name:'AbortError'});
    assert.equal(started,1);
    assert.equal(stopped,1);
  } finally {
    if(saved)globalThis.Worker=saved;
    else Reflect.deleteProperty(globalThis,'Worker');
  }
});
