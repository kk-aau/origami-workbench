import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenBasis,isGardenBasis} from '../../src/app/hydrangeaGardenBasis';
import {assembleJoin} from '../../src/app/hydrangeaJoinGeometry';
import {defaultJoinLayout} from '../../src/app/hydrangeaJoinTypes';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {computeModelSurface} from '../../src/app/modelSurfaceAnalysis';
import {computeFlatFold} from '../../src/core/flatFold';
import {splitIntersections} from '../../src/core/geometry';
import {exactSurfacePairIssue} from '../../src/core/modelExactSurfaceData';
import {defaultAngle,type Point} from '../../src/core/types';

test('留白格、基本形 C 和递归锁瓣按真实交点分段，完整求解后正反面都有认证',()=>{
  for(let n=0;n<=10;n++){
    const cp=gardenBasis(n);
    assert.deepEqual(cp.paper,{width:160,height:160});
    assert.equal(cp.segments.length,n===0?180:n===1?164:252+140*(n-2));
    assert.equal(cp.segments.filter(s=>s.assignment==='B').length,n===0?36:n===1?20:32);
    assert.equal(new Set(cp.segments.map(s=>s.id)).size,cp.segments.length);
    assert.ok(cp.segments.every(s=>s.angle===defaultAngle(s.assignment)));
    const planar=splitIntersections(cp);
    assert.deepEqual(planar.warnings,[]);
    assert.equal(planar.segments.length,cp.segments.length);
    const {result,surface}=flatFoldPublication(computeFlatFold(cp,undefined,{startingFace:0}));
    assert.equal(result.geometry.status,'ready',cp.name);
    assert.equal(result.layers.status,'solved',cp.name);
    assert.equal(result.layers.selfDiagnosis?.status,'verified',cp.name);
    const side=surface??computeModelSurface({result,side:'front',bothSides:true,shadows:true});
    assert.ok(side.status==='complete'&&side.exact&&side.opposite?.exact,cp.name);
    assert.equal(exactSurfacePairIssue(side,side.opposite,result,'front'),null,cp.name);
    assert.equal(side.exactAnalysis.verifiedCells,n===0?16:n===1?28:24*n+12);
    assert.equal(side.exact.faceIds.length,n===0?9:n===1?12:4*n);
    assert.equal(side.opposite.exact.faceIds.length,n===0?4:n===1?5:29+4*Math.max(0,n-3));
  }
});

test('每种递归花的四边都能按八线截面收边，基本形 C 只有四口',()=>{
  for(let n=2;n<=10;n++){
    const unit=gardenBasis(n);
    for(const direction of ['right','below'] as const){
      const layout={...defaultJoinLayout(),direction};
      const {cp}=assembleJoin(unit,unit,layout,'strip');
      assert.equal(cp.segments.slice(-8).map(s=>s.assignment).join(''),'VVMMMMVV');
    }
  }
  const basic=gardenBasis(1);
  const cuts=basic.segments.filter(s=>s.assignment!=='B').flatMap(s=>[s.a,s.b])
    .filter(p=>p[0]===0).map(p=>p[1]);
  assert.deepEqual(cuts.sort((a,b)=>a-b),[40,60,100,120]);
  assert.throws(()=>assembleJoin(basic,basic,defaultJoinLayout(),'strip'),/端口/);
});

test('身份由真实几何决定，同色重分段、换名、整图缩放平移不改变身份',()=>{
  const cp=gardenBasis(4);
  cp.name='其他名称';
  cp.paper={width:900,height:500};
  for(const s of cp.segments)for(const p of [s.a,s.b]){
    p[0]=p[0]*1.23-51;
    p[1]=p[1]*1.23+37;
  }
  cp.segments=cp.segments.reverse().flatMap(s=>{
    const mid:Point=[(s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2];
    return [{...s,a:mid,b:s.a},{...s,id:s.id+'-2',a:s.b,b:mid}];
  });
  assert.ok(isGardenBasis(cp,4));
  assert.equal(isGardenBasis(cp,5),false);
  const altered=gardenBasis(4);
  const mountain=altered.segments.find(s=>s.assignment==='M')!;
  mountain.assignment='V';
  mountain.angle=180;
  assert.equal(isGardenBasis(altered,4),false);
  const broken=gardenBasis(4);
  broken.segments.splice(broken.segments.findIndex(s=>s.assignment==='B'),1);
  assert.equal(isGardenBasis(broken,4),false);
  assert.ok(isGardenBasis(gardenBasis(4),4));
});

test('模板互相独立，非法圈数不能生成或识别',()=>{
  const cp=gardenBasis(0);
  cp.segments[0].a[0]=99;
  cp.paper.width=1;
  assert.deepEqual(gardenBasis(0).segments[0].a,[0,0]);
  assert.equal(gardenBasis(0).paper.width,160);
  for(const n of [-1,1.5,11,NaN,Infinity]){
    assert.throws(()=>gardenBasis(n),RangeError);
    assert.equal(isGardenBasis(cp,n),false);
  }
});
test('同款图形中指定了不同的折角不会被当成完全相同的平折来源',()=>{
  for(const angle of [null,-90,0,180]){
    const cp=gardenBasis(2);
    cp.segments.find(s=>s.assignment==='M')!.angle=angle;
    assert.equal(isGardenBasis(cp,2),false);
  }
});
